"""The University of East London's scholarships and bursaries (www.uel.ac.uk/study/fees-funding/scholarships-bursaries/...): every
page under that section in the site's sitemap. An award page has an award summary, an eligibility summary and a how-to-apply
section (and, for most, its terms and conditions); it is read from those. The index pages (all, undergraduate, postgraduate), the
guide to writing an application and Chevening (a partner scheme collected from its own source) are left out. robots.txt has no
rule for these pages and sets no crawl-delay.
Usage: python3 -I src_uel.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, sections, without_thresholds, write)

SOURCE = "uel"
BASE = "https://www.uel.ac.uk"
ROOT = f"{BASE}/study/fees-funding/scholarships-bursaries"
INSTITUTION = "University of East London"
META = {"name": "The University of East London's scholarships and bursaries", "url": ROOT, "publisher": INSTITUTION, "source_type": "university",
        "country": "GB", "terms": "robots.txt has no rule for these pages; every page of the scholarships and bursaries section in the sitemap (index pages, the application guide and partner schemes are left out)"}
PAGE = re.compile(r"^https://www\.uel\.ac\.uk/study/fees-funding/scholarships-bursaries(?:/[^/?#]+)*/?$")
PARTNER = re.compile(r"\b(chevening|commonwealth|great scholarships?|fulbright)\b", re.I)
AWARD_HEAD = re.compile(r"award (summary|eligibility)|eligibility|who qualifies|how (do i|to|can i) (apply|submit)|terms and conditions", re.I)
STOP = re.compile(r"^(terms and conditions|university of east london|quick links|find out what|give feedback|you may also|explore more|.*\bfaqs?$|further information)", re.I)
SKIP = re.compile(r"^(search|tell us|our awards|social media|explore uel|the university)", re.I)
DEADLINE = re.compile(r"\b(deadline|closing date|closes?|apply by|submitted by|no later than)\b", re.I)
HOME = re.compile(r"\bhome (fee )?(student|status|fee[- ]paying)|fee[- ]assessed as (a )?home|assessed [^.]{0,40}\bhome\b|home/EU", re.I)
NO_APPLICATION = re.compile(r"no application (is )?(necessary|required|needed)|there is no application|no need to apply|you do not need to apply", re.I)
LEVEL_PATH = (("/pg-scholarships-bursaries/", "master"), ("/postgraduate-scholarships-bursaries/", "master"), ("/undergraduate-scholarships-bursaries/", "bachelor"))


def limit_of(name, text):
    """who the award is limited to, from its own words; examples in brackets and what follows a preference are not a limit."""
    if re.search(r"qualifying (criteria|benefits)|one of the benefits|benefits listed", text or "", re.I):  # benefits that qualify are ways in, not a limit
        return None
    text = re.sub(r"\((?:for example|e\.g\.|such as|including|i\.e\.)[^)]*\)", " ", text or "")
    return group_limit(name, re.split(r"\b(?:priority|preference|prefer\w*|encouraged to apply)\b", text, maxsplit=1, flags=re.I)[0])


def get_page(f, url):
    """one page, following a redirect only one hop and only within the same site."""
    try:
        return f.get(url, redirects=False)
    except HTTPError as e:
        if 300 <= e.status < 400 and e.location and urllib.parse.urlsplit(e.location).netloc == urllib.parse.urlsplit(url).netloc:
            return f.get(e.location, redirects=False)
        raise


def convert(url, html):
    """-> (record or None, page_text, why not)"""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "svg", "nav", "footer", "header"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text, "no title"
    secs = [(h, t) for h, t in sections(body, levels=("h2",)) if not (h and SKIP.match(h))]
    if not any(h and AWARD_HEAD.search(h) for h, _ in secs):
        return None, page_text, "an index or guide page, not one award"
    if PARTNER.search(name):
        return None, page_text, "a partner scheme collected from its own source"
    # the award's own words: everything up to its terms, FAQs and links
    own = []
    for h, t in secs:
        if h and STOP.match(h) and not re.match(r"further information", h, re.I):
            break
        own.append((h, t or ""))
    byhead = {(h or "").lower(): t for h, t in own}
    flat = lambda ts: clean(" ".join(x.replace("\n", " ") for x in ts)) or ""
    text = flat(t for _, t in own)
    summary = flat(t for h, t in own if not re.search(r"eligib|apply|further|qualif", h or "", re.I))
    elig = next(("; ".join(t.split("\n")) for h, t in own if re.search(r"eligib|qualif", h or "", re.I)), None)
    how = next((t.replace("\n", " ") for h, t in own if re.search(r"apply|submit", h or "", re.I)), None)
    sents = [x for h, tx in own if not re.search(r"eligib|apply|further|qualif", h or "", re.I) for ln in tx.split("\n")
             for x in re.split(r"(?<=[.!?])\s+", ln) if x]  # a sentence, or a line of a list
    value_line = next((x for x in sents if re.search(r"£\s?\d", without_thresholds(x)) and not re.search(r"\bfees? of £|£[\d,]+ per year\)", x, re.I)), "")
    line, lo, hi, cur = money_line(without_thresholds(value_line), "GBP") if value_line else (None, None, None, None)
    dl = next((x for x in re.split(r"(?<=[.!?])\s+|\n+", " ".join(t for _, t in own)) if DEADLINE.search(x) and parse_date(x)), None)
    closes = parse_date(dl) if dl else None
    words = " ".join(x for x in [summary, elig, how] if x)
    dom, intl = audience(words, "GB")
    if dom is None and not intl and HOME.search(words):
        dom, intl = True, False
    path = url.replace(ROOT, "") + "/"
    levels = sorted({v for k, v in LEVEL_PATH if k in path for v in [v]}) or sorted(set(levels_in(f"{name} {summary[:300]}")) - {"language", "vocational"})
    levels = sorted(set(levels_in(f"{name} {elig or ''}")) & {"bachelor", "master", "phd"}) or levels if not any(k in path for k, _ in LEVEL_PATH) else levels
    automatic = bool(NO_APPLICATION.search(f"{how or ''} {text}"))
    category = category_of(name, default="") or category_of(f"{name} {summary[:400]}") or "scholarship"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": value_line if (lo or hi) else None, "deadline": dl if closes else None}.items() if v}
    r = record(
        SOURCE, url.replace(ROOT + "/", "").strip("/"), name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {summary[:300]}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig or ''}", "GB"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(value_line) if (lo or hi) else None,
        amount_note=(clean(value_line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=summary[:700] or None,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"how_to_apply": (how or "")[:1500] or None, "restricted_to": limit_of(name, elig or "")}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )
    return r, page_text, None


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
    robots = f.get(f"{BASE}/robots.txt", cache=False)
    queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots) or [f"{BASE}/sitemap.xml"]
    seen, urls = set(), set()
    while queue:
        sm = queue.pop(0).replace("&amp;", "&")
        if sm in seen:
            continue
        seen.add(sm)
        try:
            body = f.get(sm)
        except (HTTPError, Blocked):
            continue
        locs = [u.strip() for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            urls |= {u for u in locs if PAGE.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.replace(ROOT, "").strip("/") or "scholarships-bursaries"
        try:
            html = get_page(f, url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text, why = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": [why]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

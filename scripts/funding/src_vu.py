"""Victoria University's (Melbourne) scholarship pages (www.vu.edu.au/apply-to-study/scholarships/...): every page in the
site's sitemap. A page either describes one scholarship, or lists several, each in its own expandable section (its name
on the button, its terms inside); FAQ-style sections ("How to apply", "Eligibility") are not awards. robots.txt has no
rule for these pages and sets no crawl-delay.
Usage: python3 -I src_vu.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, slugify, without_thresholds, write)

SOURCE = "vu"
BASE = "https://www.vu.edu.au"
INSTITUTION = "Victoria University"
META = {"name": "Victoria University's scholarships (Melbourne)", "url": f"{BASE}/apply-to-study/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.vu\.edu\.au/apply-to-study/scholarships/[^?#]+$")
AWARD = re.compile(r"\b(scholarships?|bursar(y|ies)|grants?|awards?|fellowships?|prizes?|stipends?)\b", re.I)
NOT_AWARD = re.compile(r"^(how to|eligibility|who can|what|when|faq|frequently|important|terms|conditions|contact|selection|apply|"
                       r"application|key dates|more information|other|related|find|search|browse|about|applying|scholarship (eligibility|payments)|"
                       r"(equity|merit) \(\w+\) scholarships$)\b", re.I)
GROUP_AU = re.compile(r"\b(aboriginal|torres strait islander|indigenous|first nations|refugees?|asylum seekers?|humanitarian visa|women|female|"
                      r"disabilit\w*|disabled|care leavers?|(?:son|daughter|child|children)s? of)\b", re.I)
INDIGENOUS = re.compile(r"\b(aboriginal|torres strait islander|indigenous|first nations)\b", re.I)
DEADLINE = re.compile(r"\b(?:close[sd]?|closing date|deadline|applications? (?:are )?due|apply by)\b[^.;]{0,50}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)


def text_of(el):
    parts = [x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in el.find_all(["p", "li"]) if not x.find(["p", "li"])]
    return clean(" ".join(parts)) or clean(el.get_text(" ", strip=True))


def build(url, ref, name, body, page_text, page_title):
    money_line_text = next((ln for ln in re.split(r"(?<=[.;])\s+", body or "") if re.search(r"\$\s?\d", ln)), "")
    money = without_thresholds(money_line_text)
    line, lo, hi, cur = money_line(money, "AUD", dollar="AUD") if money else (None, None, None, None)
    m = DEADLINE.search(body or "")
    closes = parse_date(m.group(1)) if m else None
    context = f"{url} {page_title}"
    if re.search(r"international", f"{name} {context}", re.I) and not re.search(r"domestic", name, re.I):
        dom, intl = False, True
    elif re.search(r"\bdomestic\b", f"{name} {context}", re.I):
        dom, intl = True, False
    else:
        dom, intl = audience(body, "AU")
    limit = group_limit(name, body or "", words=GROUP_AU)
    if limit and INDIGENOUS.search(limit):
        dom, intl = True, False
    levels = sorted(set(levels_in(f"{name} {context}")) - {"language"})
    if re.search(r"research|phd|doctoral|rtp\b", f"{name} {url}", re.I) and not levels:
        levels = ["phd"]
    automatic = bool(re.search(r"(separate )?application is not required|automatically (be )?(considered|assessed|awarded)|"
                               r"no (separate )?application|you don't need to apply|you do not need to apply", body or "", re.I))
    category = category_of(name, default="") or category_of(f"{name} {money_line_text}")
    if re.search(r"\b(fee reduction|tuition fee reduction|% (tuition )?fee|discount)\b", f"{name} {(body or '')[:300]}", re.I) and not lo:
        category = "tuition_discount"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(body or "") if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": money_line_text if (lo or hi) else None, "deadline": m.group(1) if closes else None}.items() if v}
    return record(
        SOURCE, ref, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(name))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {body or ''}", "AU"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money_line_text) if (lo or hi) else None,
        amount_note=(clean(money_line_text) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Closing date"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(body or ""),
        description=(body or "")[:700] or None, eligibility=None, contact_emails=emails, language="en",
        details={k: v for k, v in {"page": page_title, "restricted_to": limit}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )


def convert(url, html):
    """the records on one page: one per award section, or the page itself when it is about one award."""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean((s.body or s).get_text(" ", strip=True)) or ""
    h1 = s.find("h1")  # the title sits in the page's banner, outside <main>
    title = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else ""
    slug = url.split("/scholarships/", 1)[1]
    out = []
    for item in main.select("div.vu-accordion__item"):
        btn, dd = item.select_one(".vu-accordion__button-text"), item.select_one("dd.vu-accordion__content")
        name = clean(re.sub(r"\s+", " ", btn.get_text(" ", strip=True))) if btn else None
        if not name or not dd or not AWARD.search(name) or NOT_AWARD.search(name):
            continue
        out.append(build(url, f"{slug}#{slugify(name, 60)}", name, text_of(dd), page_text, title))
    if not out and title and AWARD.search(title) and not re.search(r"^(scholarships?|graduate research scholarships|"
                                                                    r"international (student )?scholarships)$", title, re.I):
        content = main.select_one("div.vu-markup") or main
        out.append(build(url, slug, title, text_of(content), page_text, title))
    return out, page_text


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
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.split("/scholarships/", 1)[1]
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            found, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not found:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (a guide or list with no award sections)"]})
        for r in found:
            bad = check(r, page_text)
            if not bad and norm_for_match(r["name"]) in names:  # an award listed on two pages is kept once
                folded += 1
                continue
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
            if not bad:
                names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} listed twice, folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

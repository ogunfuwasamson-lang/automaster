"""The British Columbia Institute of Technology's awards, scholarships and bursaries
(www.bcit.ca/financial-aid/awards-scholarships-bursaries/<page>/): every page under that path in the site's sitemap. One
page is one award or award programme (BC Graduate Scholarship, BCIT Bursaries, Entrance Awards, the Student Housing Bursary,
the Cost of Living Grant for International Students ...), read from its h1 and its text; the index page, the lists of past
recipients and the list of other organisations' (external) awards are left out. robots.txt has no rule for these pages and
sets no crawl-delay (the 2-second pause between requests is kept anyway).
Usage: python3 -I src_bcit.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, sections, without_thresholds, write)

SOURCE = "bcit"
BASE = "https://www.bcit.ca"
INSTITUTION = "British Columbia Institute of Technology"
ROOT = f"{BASE}/financial-aid/awards-scholarships-bursaries/"
META = {"name": "BCIT's awards, scholarships and bursaries", "url": ROOT, "publisher": INSTITUTION, "source_type": "university",
        "country": "CA", "terms": "robots.txt has no rule for these pages; every page under the awards path in the sitemap"}
PAGE = re.compile(r"^https://www\.bcit\.ca/financial-aid/awards-scholarships-bursaries/(?:[^/?#]+/)*[^/?#]*$")
NOT_AN_AWARD = {"": "index of the awards (not one award)", "award-recipients": "past recipients (not an award)",
                "past-awards-recipients": "past recipients (not an award)", "external-awards": "other organisations' awards (a list, not BCIT's own)"}
GROUP_CA = re.compile(r"\b(indigenous|first nations|métis|metis|inuit|aboriginal|women(?!['’]s)|female|black|refugees?|"
                      r"disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
DATE = r"(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\.? \d{1,2}(?:st|nd|rd|th)?,? 20\d\d|" \
       r"\d{1,2}(?:st|nd|rd|th)? (?:January|February|March|April|May|June|July|August|September|October|November|December),? 20\d\d)"
DEADLINE_CUE = re.compile(r"deadline|apply by|applications? (?:close|due)|closing date|application window|must be received|submitted by", re.I)
OPENS_CUE = re.compile(r"\b(?:re-?open(?:s|ing)?|opens?|opening)\b", re.I)


def dates_near(lines, cue):
    """the full dates in the sentences of a line that matches cue and of the two lines after it: [(sentence, date, its words)]."""
    out = []
    for i, line in enumerate(lines):
        if cue.search(line):
            for sent in re.split(r"(?<=[.;!?])\s+", " ".join(lines[i:i + 3])):
                m = re.search(DATE, sent)
                if m and parse_date(m.group(0)):
                    out.append((sent, parse_date(m.group(0)), m.group(0)))
    return out


def convert(url, html):
    """the award (or award programme) on one page; None for an index or a list of other organisations' awards."""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "aside", "footer", "header"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    slug = url[len(ROOT):].strip("/") if url.startswith(ROOT) else url.rstrip("/").rsplit("/", 1)[-1]
    if slug.rsplit("/", 1)[-1] in NOT_AN_AWARD:
        return None, page_text
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text
    lines = [x for x in (clean(l) for l in body.get_text("\n", strip=True).split("\n")) if x]
    text = "\n".join(lines)
    secs = sections(body, levels=("h2", "h3", "h4"))
    first = secs[0][1] if secs else text
    intro = clean(first.replace(name, "", 1)) or ""
    elig = next((t for h, t in secs if h and re.search(r"eligib", h, re.I)), None)
    # the first sentence that states an amount (not a course-load table or a fund's total)
    money_text = next((x for l in lines for x in re.split(r"(?<=[.;])\s+", l) if re.search(r"\$\s?\d", x)), "")
    line, lo, hi, cur = money_line(without_thresholds(money_text), None, dollar="CAD") if money_text else (None, None, None, None)
    # "Applications will reopen on January 11, 2027" under a "deadline" heading is an opening date, not a deadline
    closes, closes_words = next(((d, w) for sent, d, w in dates_near(lines, DEADLINE_CUE) if not OPENS_CUE.search(sent)), (None, None))
    opens, opens_words = next(((d, w) for sent, d, w in dates_near(lines, OPENS_CUE) if OPENS_CUE.search(sent)), (None, None))
    if opens and closes and opens > closes:  # a later opening is the next round's, not this round's start
        opens, opens_words = None, None
    own = "\n".join(l for l in lines if not re.search(r"\bprefer\w*|course load", l, re.I))
    dom, intl = audience(own, "CA")
    automatic = bool(re.search(r"no application is (required|needed)|considered automatically|awarded automatically", text, re.I))
    category = category_of(name, default="") or category_of(f"{name} {intro[:200]}")
    levels = sorted(set(levels_in(f"{name}. {re.split(r'(?<=[.])\s', intro)[0] if intro else ''}")) - {"language", "school"})
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": money_text if (lo or hi) else None, "deadline": closes_words if closes else None}.items() if v}
    return record(
        SOURCE, slug, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="CA", institution=INSTITUTION, host_countries=["CA"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {intro[:300]}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(own, "CA"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money_text) if (lo or hi) else None,
        amount_note=(clean(money_text) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        opens_on=opens, application_mode="automatic" if automatic else "direct", requirements=requirements_in(text),
        description=intro[:800] or None, eligibility=(elig or "")[:1500] or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"opens_text": opens_words,
                                   "need_based": bool(re.search(r"financial need", text, re.I)) or None,
                                   "restricted_to": group_limit(name, own, words=GROUP_CA)}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def get_page(f, url):
    """the page, following one redirect that stays on the same site (a trailing slash); never another site."""
    try:
        return f.get(url, redirects=False), url
    except HTTPError as e:
        if 300 <= e.status < 400 and e.location and urllib.parse.urlsplit(e.location).netloc == urllib.parse.urlsplit(url).netloc:
            return f.get(e.location, redirects=False), e.location
        raise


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
    records, rejected, names = [], [], set()
    for url in urls[:limit] if limit else urls:
        ref = url[len(ROOT):].strip("/") or "index"
        try:
            html, final = get_page(f, url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(final, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": [NOT_AN_AWARD.get("" if ref == "index" else ref.rsplit("/", 1)[-1], "not an award page (no heading)")]})
            continue
        bad = check(r, page_text)
        if not bad and r["name"].lower() in names:  # an award listed twice is kept once
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(r["name"].lower())
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

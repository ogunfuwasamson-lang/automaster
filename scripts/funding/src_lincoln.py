"""The University of Lincoln's scholarships and bursaries (www.lincoln.ac.uk/studywithus/scholarshipsandbursaries/<award>/):
every award page in the site's sitemap, read from its facts (level of study, fee status, mode of study, whether an
application is needed) and its sections (who it's for, the amount, eligibility, how to apply, deadlines). robots.txt has
no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_lincoln.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "lincoln"
BASE = "https://www.lincoln.ac.uk"
INSTITUTION = "University of Lincoln"
META = {"name": "The University of Lincoln's scholarships and bursaries", "url": f"{BASE}/studywithus/scholarshipsandbursaries/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.lincoln\.ac\.uk/studywithus/scholarshipsandbursaries/[^/]+/?$")
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "postgraduate taught": "master", "postgraduate research": "phd",
         "phd": "phd", "masters": "master", "master's": "master", "foundation": "bachelor"}
DEADLINE = re.compile(r"\b(?:deadline|closing date|closes?|apply by|submitted by|no later than)\b[^.;]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)


def facts(main):
    out = {}
    for box in main.select("div.scholarshipInfo"):
        st = box.find("strong")
        if not st:
            continue
        k = (clean(st.get_text(" ", strip=True)) or "").lower()
        out[k] = clean(box.get_text(" ", strip=True).replace(st.get_text(" ", strip=True), "", 1)) or ""
    return out


def sections(main):
    out = {}
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name == "h2":
                break
            items = sib.find_all("li")
            parts.append(" ".join(x.get_text(" ", strip=True) + ";" for x in items) if items else sib.get_text(" ", strip=True))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.body or s  # the facts and the title sit outside the page's <main>
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(main)
    if not name or not f:
        return None, page_text
    sec = sections(main)
    who = sec.get("who is it for?") or sec.get("who is it for")
    amount_key = next((k for k in sec if re.search(r"amount|value|award", k)), None)
    value = sec.get(amount_key) or ""
    first = re.split(r"(?<=\.)\s", value, maxsplit=1)[0] if value else ""
    money = without_thresholds(first)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", money) else (None, None, None, None)
    elig = sec.get("eligibility") or sec.get("eligibility criteria")
    how = next((v for k, v in sec.items() if re.search(r"apply|application", k)), None)
    fee = f.get("fees status") or f.get("fee status") or ""
    if fee:
        intl = bool(re.search(r"international|overseas|\beu\b|all", fee, re.I))
        dom = bool(re.search(r"\bhome\b", fee, re.I)) and not intl
    else:
        dom, intl = audience(" ".join(x for x in [who, elig] if x), "GB")
    levels = sorted({v for part in re.split(r",\s*|\s+and\s+|\s{2,}", (f.get("level of study") or "").lower()) for k, v in LEVEL.items()
                     if part.strip() == k}) or sorted(set(levels_in(f"{name} {f.get('level of study') or ''}")) - {"language", "vocational"})
    words = " ".join(x for x in [who, value, elig, how] if x)
    m = DEADLINE.search(words)
    closes = parse_date(m.group(1)) if m else None
    automatic = bool(re.search(r"^no\b", f.get("application required") or "", re.I)) or \
        bool(re.search(r"automatically (be )?(considered|assessed|awarded)|no (separate )?application (is )?(required|needed)", words, re.I))
    category = category_of(name, default="") or category_of(f"{name} {first}")
    # a country scholarship ("Nigeria Scholarship", "China Advanced Entry Undergraduate Scholarship") is for students from that country
    named = re.match(r"^([A-Z][A-Za-z]+(?: [A-Z][a-z]+)?) (?:Advanced Entry )?(?:Undergraduate |Postgraduate )?Scholarships?$", name)
    country = iso(named.group(1)) if named else None
    countries = [country] if country and country != "GB" else nationalities_in(f"{name}. {elig or ''}", "GB")
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": first if (lo or hi) else None, "deadline": m.group(1) if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {who or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=countries, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(first) if (lo or hi) else None,
        amount_note=value[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=who,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f, "how_to_apply": how, "restricted_to": group_limit(name, f"{who or ''} {elig or ''}")}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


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
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no facts)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

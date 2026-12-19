"""Università Bocconi's funding for students (www.unibocconi.it/en/current-students/funding/...): its funding programmes,
read from each programme's page in the site's sitemap: tuition waivers (full and partial), the ISU Bocconi scholarship,
merit, excellence, women's, artificial-intelligence and sport awards, mobility grants, the 200-hours work-study
programme and loans. Most of the section's pages are parts of a programme (rules, documentation, deadlines, results,
economic requirements), and most pages exist once per academic year: only programme pages are read, and of each
programme's yearly pages the latest is kept (bachelor's and master's versions are separate programmes). robots.txt has
no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_bocconi.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, group_limit, money_line, parse_date, period_in,
                    record, requirements_in, without_thresholds, write)

SOURCE = "bocconi"
BASE = "https://www.unibocconi.it"
INSTITUTION = "Università Bocconi"
META = {"name": "Università Bocconi's funding programmes", "url": f"{BASE}/en/current-students/funding",
        "publisher": INSTITUTION, "source_type": "university", "country": "IT",
        "terms": "robots.txt has no rule for these pages; the programme pages in the sitemap, the latest academic year of each"}
PAGE = re.compile(r"^https://www\.unibocconi\.it/en/current-students/funding/[^?#]+$")
PROGRAMME = re.compile(r"waiver|reduction|scholarship|award|grant|work-study|loans?(?![a-z])|fees-relief", re.I)
PART = re.compile(r"application|documentation|deadlines|procedure|rules|renewal|revocation|regulations|outcome|information|technical|"
                  r"legalization|economic|movable|cost-attendance|registries|household|years-prior|results|regularity|bonus|dining|"
                  r"amount|contact|disclosure|applicants|support-programs|instructions|grounds|introduction|limits|sap-policy|"
                  r"other-opportunities|integrations", re.I)
YEAR = re.compile(r"(?:-ay)?-(20\d\d)-(?:20)?(\d\d)(?=-|$)|-(2[0-9])-(2[0-9])$")


def programme_key(slug):
    """a programme's yearly pages share a key: the slug without its academic year or a trailing number."""
    key = re.sub(r"(?:-ay)?-20\d\d-(?:20)?\d\d(?=-|$)|-\d\d-\d\d$|^ay-20\d\d-\d\d-|-\d$", "", slug)
    return re.sub(r"(?:-ay)?-20\d\d-(?:20)?\d\d(?=-|$)", "", key)


def year_of(slug, title):
    m = re.search(r"(20\d\d)\s*[-/]\s*(?:20)?(\d\d)", f"{slug} {title}")
    return int(m.group(1)) if m else 0


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "header"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text
    paras = [clean(x.get_text(" ", strip=True)) for x in main.find_all(["p", "li"]) if not x.find(["p", "li"])]
    body = " ".join(p + (";" if p and not p.endswith((".", ":", ";")) else "") for p in paras if p)
    if len(body) < 120:
        return None, page_text
    sentences = re.split(r"(?<=[.;])\s+", body)
    money_text = next((x for x in sentences if re.search(r"€\s?\d|\d[\d.,]*\s?(?:€|euro)", x, re.I)), "")
    line, lo, hi, cur = money_line(without_thresholds(money_text), "EUR", dollar=None) if money_text else (None, None, None, None)
    deadline_text = next((x for x in sentences if re.search(r"\b(deadline|by|no later than|until|within)\b", x, re.I) and re.search(
        r"\b\d{1,2}\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d", x)), "")
    closes = parse_date(deadline_text)
    quote = re.search(r"\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d", deadline_text)
    path = url.split("/funding/", 1)[1]
    level = ["bachelor"] if path.startswith("funding-bachelor-science-and-law-programs") else \
        ["master"] if path.startswith("funding-master-science-programs") else ["bachelor", "master"]
    pct = re.search(r"\b(\d{2,3})\s?%", f"{name} {body[:400]}")
    category = "tuition_discount" if re.search(r"waiver|reduction|fees relief", name, re.I) else \
        "loan" if re.search(r"\bloans?\b", name, re.I) else "work_study" if re.search(r"work-study", name, re.I) else \
        category_of(name, default="") or "scholarship"
    automatic = bool(re.search(r"automatically (assigned|awarded|granted)|no application (is )?(required|needed)", body, re.I))
    evidence = {k: v for k, v in {"name": name, "amount": money_text if (lo or hi) else None,
                                  "deadline": quote.group(0) if closes and quote else None}.items() if v}
    return record(
        SOURCE, path, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="IT", institution=INSTITUTION, host_countries=["IT"], levels=level,
        fields=sorted(set(fields_in(name))) or ["any"], domestic_only=None, intl_eligible=None, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money_text) if (lo or hi) else None,
        amount_note=(clean(money_text) or "")[:300] or (f"{pct.group(1)}% of tuition" if pct and category == "tuition_discount" else None),
        deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(body), description=body[:800],
        eligibility=body[:1500], language="en",
        details={k: v for k, v in {"section": path.split("/", 1)[0] if "/" in path else None,
                                   "restricted_to": group_limit(name, body)}.items() if v},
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
    programmes = [u for u in urls if PROGRAMME.search(u.rsplit("/", 1)[-1]) and not PART.search(u.rsplit("/", 1)[-1])]
    print(f"sitemap: {len(urls)} funding pages, {len(programmes)} programme pages", flush=True)
    rejected = [{"source_ref": u.split("/funding/", 1)[1], "name": None, "problems": ["part of a programme (rules, documents, dates) or a guide"]}
                for u in urls if u not in programmes]
    best = {}
    for url in programmes[:limit] if limit else programmes:
        ref = url.split("/funding/", 1)[1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a programme page (too little text)"]})
            continue
        bad = check(r, page_text)
        if bad:
            rejected.append({"source_ref": ref, "name": r["name"], "problems": bad})
            continue
        section, _, slug = ref.rpartition("/")
        key = (section, programme_key(slug))
        rank = (year_of(slug, r["name"]), len(r.get("description") or ""))
        if key not in best or rank > best[key][0]:
            if key in best:
                rejected.append({"source_ref": best[key][1]["source_ref"], "name": best[key][1]["name"], "problems": ["an earlier year of a programme that is kept"]})
            best[key] = (rank, r)
        else:
            rejected.append({"source_ref": ref, "name": r["name"], "problems": ["an earlier year of a programme that is kept"]})
    records = [v[1] for v in best.values()]
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""The University of Queensland's scholarship pages (scholarships.uq.edu.au): every scholarship in the site's sitemap,
domestic and international, read from each page's own facts list (student type, level, area, value, duration, number
awarded, opening and closing dates) and its eligibility, application and contact sections. Every quoted fact is checked
against the page. robots.txt disallows only Drupal's system folders. UQ's awards are taken from here rather than from
Study Australia's listing (src_studyaustralia leaves UQ out), so each award is in the catalog once.
Usage: python3 -I src_uq.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, money_line, parse_date, period_in, record,
                    requirements_in, sections, write)

SOURCE = "uq"
BASE = "https://scholarships.uq.edu.au"
META = {"name": "The University of Queensland scholarships", "url": f"{BASE}/", "publisher": "The University of Queensland", "source_type": "university",
        "country": "AU", "terms": "robots.txt disallows Drupal system folders only; public scholarship pages"}
INSTITUTION = "The University of Queensland"
# a page can list "Domestic, International" while its eligibility asks you to be an Aboriginal and/or Torres Strait Islander
# person: those are Australia's own Indigenous students, so the award is labelled domestic
ATSI_ONLY = re.compile(r"\b(eligible if you:?\s*are|you must be|must be|applicants must be|open to|available to|only for)\s+(an?\s+)?(australian\s+)?"
                       r"(aboriginal|torres strait islander)\b", re.I)
LEVEL = {"undergraduate": ["bachelor"], "honours": ["bachelor"], "postgraduate coursework": ["master"], "postgraduate research": ["phd"],
         "higher degree by research": ["phd"], "research": ["phd"], "doctoral": ["phd"], "masters by research": ["master", "phd"], "high school": ["school"]}


def facts(main):
    out = {}
    for dl in main.select("dl"):
        for dt in dl.select("dt"):
            dd = dt.find_next_sibling("dd")
            if dd:
                # tidy "Undergraduate,\n Honours" lists without touching amounts: "4,500" keeps its comma (4 dec 2026 review)
                out[clean(dt.get_text(" ", strip=True)).lower()] = clean(re.sub(r"\s*,\s+", ", ", dd.get_text(" ", strip=True)))
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.select_one("h1")
    name = clean(h1.get_text(" ", strip=True)) if h1 else None
    f = facts(main)
    secs = {(h or "").lower(): t for h, t in sections(s, within=main) if t}
    elig = secs.get("eligibility")
    how = secs.get("how to apply")
    sel = secs.get("selection criteria")
    about = secs.get("about this scholarship")
    contact = secs.get("contact") or ""
    value = f.get("scholarship value")
    line, lo, hi, cur = money_line(value or "", "AUD", dollar="AUD")
    student = (f.get("student type") or "").lower()
    intl = "international" in student
    dom = "domestic" in student and not intl
    if intl and ATSI_ONLY.search(elig or ""):
        intl, dom = False, True
    levels = sorted({x for part in (f.get("study level") or "").lower().split(", ") for k, v in LEVEL.items() if k in part for x in v})
    area = f.get("study area") or ""
    fields = ["any"] if re.search(r"\b(all|any) (study )?areas?\b", area, re.I) else sorted(set(fields_in(area)))
    opens, closes = parse_date(f.get("applications open") or ""), parse_date(f.get("applications close") or "")
    rolling = bool(re.search(r"open all year|ongoing|rolling|no closing", " ".join(f.values()), re.I))
    m = re.search(r"(\d+(?:\.\d+)?)\s*(year|month|semester|week)", f.get("scholarship duration") or "", re.I)
    months = int(float(m.group(1)) * {"year": 12, "month": 1, "semester": 6, "week": 0.25}[m.group(2).lower()]) if m else None
    n = re.match(r"^\s*(\d{1,4})\b", f.get("number awarded") or "")
    docs = [clean(x) for x in (how or "").split("\n") if x and 3 < len(x) < 200
            and not re.match(r"^(you.ll need|we.ll|please|if you|apply|refer to|use our|details for|see |visit|read |find out)", x, re.I)]
    text_all = " ".join(x for x in [name, elig, value, about] if x)
    evidence = {k: v for k, v in {"name": name, "amount": value, "deadline": f.get("applications close") if closes else None,
                                  "eligibility": (elig or "")[:300] or None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1],
        name=name,
        url=url,
        source_url=url,
        sponsor=INSTITUTION,
        provider_type="university",
        provider_country="AU",
        institution=INSTITUTION,
        host_countries=["AU"],
        levels=levels,
        fields=fields,
        domestic_only=dom,
        intl_eligible=intl,
        category=category_of(name) if category_of(name, default="") else category_of(text_all),
        amount_min=lo,
        amount_max=hi,
        currency=cur,
        amount_period=period_in(value) if lo is not None else None,
        amount_note=value,
        awards_count=int(n.group(1)) if n else None,
        duration_months=months,
        opens_on=opens,
        deadline=closes,
        deadlines=[{"date": closes, "label": f"Applications close {f.get('applications close')}"}] if closes else [],
        rolling=rolling,
        application_mode="direct",
        requirements={**requirements_in(" ".join(x for x in [elig, sel] if x)),
                      **({"need_based": True} if re.search(r"financial (hardship|need)", " ".join([f.get("scholarship focus") or "", sel or ""]), re.I) else {})},
        documents=docs[:20],
        description=clean("\n".join(x for x in [about, sel] if x)),
        eligibility=elig,
        contact_emails=sorted(set(EMAIL.findall(contact))),
        language="en",
        details={"enrolment_status": f.get("enrolment status"), "student_type": f.get("student type"), "study_level": f.get("study level"),
                 "study_area": area or None, "focus": f.get("scholarship focus"), "duration_text": f.get("scholarship duration"),
                 "selection_criteria": sel, "how_to_apply": how},
        evidence=evidence,
        review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    sitemap = f.get(f"{BASE}/sitemap.xml")
    urls = sorted({u.replace("http://", "https://") for u in re.findall(r"<loc>([^<]+/scholarship/[^<]+)</loc>", sitemap)})
    records, rejected = [], []
    for i, url in enumerate(urls[:limit] if limit else urls, 1):
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": url.rsplit("/", 1)[-1], "name": None, "problems": [str(e)]})
            continue
        r, page_text = convert(url, html)
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 50 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"sitemap {len(urls)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

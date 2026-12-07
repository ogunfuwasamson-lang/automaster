"""Study Australia's scholarship search (Australian Government, search.studyaustralia.gov.au): every listing, read from
the structured data each page carries, so the fields are the government's own. robots.txt allows everything.
Usage: python3 -I src_studyaustralia.py [max_pages]
"""
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import EMAIL, Fetcher, HTTPError, audience, check, clean, fields_in, levels_in, parse_date, record, write

BASE = "https://search.studyaustralia.gov.au"
SOURCE = "studyaustralia"
META = {"name": "Study Australia scholarship search", "url": f"{BASE}/scholarships", "publisher": "Australian Government (Austrade)",
        "source_type": "database", "country": "AU", "terms": "robots.txt: User-agent * Disallow (nothing); public government listing"}

LEVEL = {"undergraduate_vet": ["bachelor", "vocational"], "postgraduate": ["master", "phd"], "elicos": ["language"], "schools": ["school"],
         "vet": ["vocational"], "undergraduate": ["bachelor"]}


def page_data(text):
    m = re.search(r'data-page="([^"]+)"', text)
    return json.loads(html.unescape(m.group(1)))["props"] if m else {}


def category_of(name, amount_text):
    t = f"{name} {amount_text or ''}".lower()
    if re.search(r"\b(discount|concession|fee (reduction|waiver)|tuition (fee )?(reduction|remission)|% off|per ?cent (off|discount))\b", t):
        return "tuition_discount"
    if "bursary" in t:
        return "bursary"
    if "fellowship" in t:
        return "fellowship"
    if re.search(r"\bprize\b|\bmedal\b", t):
        return "prize"
    if re.search(r"\bgrant\b", t) and "scholarship" not in t:
        return "grant"
    return "scholarship"


def months(duration, unit):
    if not duration:
        return None
    unit = (unit or "").lower()
    return int(duration * {"year": 12, "years": 12, "month": 1, "months": 1, "week": 0.25, "weeks": 0.25, "semester": 6, "semesters": 6}.get(unit, 0)) or None


def convert(s):
    org = (s.get("organisations") or [{}])[0]
    otype_text = " ".join(filter(None, [(org.get("organisation_type") or {}).get("type"), (org.get("simple_organisation_type") or {}).get("type")])).lower()
    school = "school" in otype_text
    otype = "other" if school else "university" if ("university" in otype_text or "higher education" in otype_text) else "government" if "government" in otype_text else "other"
    name = clean(s.get("name"))
    amount_text = clean(s.get("amount_comment"))
    amt_annual, amt_max = s.get("amount_annual"), s.get("amount_max")
    levels = sorted({x for lv in (s.get("level_of_studies") or []) for x in LEVEL.get(lv.get("ds_key"), [])})
    if levels == ["master", "phd"]:  # "postgraduate": narrow to research or coursework when the text says which
        said = set(levels_in(f"{name} {s.get('description') or ''} {s.get('eligibility') or ''}")) & {"master", "phd"}
        levels = sorted(said) or levels
    if school and not levels:
        levels = ["school"]
    fields = ["any"] if s.get("is_all_fos") else sorted({f for fo in (s.get("field_of_studies") or []) for f in fields_in(fo.get("name"))})
    cits = s.get("country_of_citizenship") or {}
    if isinstance(cits, dict):  # {"<id>": "Kenya"} or {"Kenya": <id>}: keep the names, whichever side they're on
        nat_names = [x for kv in cits.items() for x in kv if isinstance(x, str) and not x.isdigit()]
    else:
        nat_names = [c.get("name") if isinstance(c, dict) else c for c in cits if isinstance(c, (dict, str))]
    from common import iso
    nationalities = sorted({iso(n) for n in nat_names if iso(n)})
    intl, dom = bool(s.get("is_for_international_students")), bool(s.get("is_for_australian_students"))
    # the listing's own flags first; where its words say citizens and residents only, the words win (4 dec 2026 review:
    # a Monash award for "An Australian citizen ... permanent resident" was flagged as open to international students)
    said_dom, said_intl = audience(" ".join(filter(None, [s.get("eligibility"), s.get("description")])), "AU")
    if said_dom:
        intl, dom = False, True
    elif said_intl:
        intl = True
    closing = clean(s.get("closing_date"))
    deadline = parse_date(s.get("to_date")) or parse_date(closing)
    opens = parse_date(s.get("from_date"))
    text_all = " ".join(filter(None, [s.get("description"), s.get("eligibility"), amount_text, closing]))
    evidence = {k: v for k, v in {"name": name, "amount": amount_text, "deadline": closing, "eligibility": (clean(s.get("eligibility")) or "")[:300] or None,
                                  "provider": org.get("name")}.items() if v}
    web = (s.get("web_address") or "").strip()
    if web and not re.match(r"^https?://", web):
        web = "https://" + web.lstrip("/")
    web = web if re.match(r"^https?://[^\s]+$", web) else ""
    url = web or f"{BASE}/scholarship/{s['slug']}/{s['id']}"
    return record(
        SOURCE, s["id"],
        name=name,
        url=url,
        apply_url=web or None,
        source_url=f"{BASE}/scholarship/{s['slug']}/{s['id']}",
        sponsor=clean(org.get("name")),
        provider_type=otype,
        provider_country="AU",
        institution=clean(org.get("name")),
        host_countries=["AU"],
        levels=levels,
        fields=fields,
        nationalities=nationalities,
        domestic_only=dom and not intl,
        intl_eligible=intl,
        category=category_of(name, amount_text),
        amount_min=float(amt_annual) if amt_annual else None,
        amount_max=float(amt_max) if amt_max else (float(amt_annual) if amt_annual else None),
        currency="AUD" if (amt_annual or amt_max) else None,
        amount_period="per_year" if amt_annual else ("one_off" if (s.get("frequency_name") or "").lower().startswith("once") else None),
        amount_note=amount_text,
        awards_count=int(s["number_per_year"]) if str(s.get("number_per_year") or "").isdigit() else None,
        duration_months=months(s.get("duration"), s.get("duration_name")),
        opens_on=opens,
        deadline=deadline,
        deadlines=[{"date": deadline, "label": "closing date"}] if deadline else [],
        rolling=bool(closing and re.search(r"\b(ongoing|open all year|year[- ]round|rolling|continuous)\b", closing, re.I)),
        requirements={k: v for k, v in {"age_min": s.get("age_min"), "age_max": s.get("age_max")}.items() if v},
        description=clean(s.get("description")),
        eligibility=clean(s.get("eligibility")),
        contact_emails=sorted(set(EMAIL.findall(text_all))),
        language="en",
        details={"frequency": s.get("frequency_name"), "organisation_type": (org.get("organisation_type") or {}).get("type"), "tenable_overseas": s.get("is_tenable_overseas"),
                 "institution_ref": {"registry": "cricos", "id": org.get("cricos_code")} if org.get("cricos_code") else None,
                 "closing_text": closing},
        evidence=evidence,
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    first = page_data(f.get(f"{BASE}/scholarships"))
    total = first["scholarships"]["meta"]["total"]
    per = len(first["scholarships"]["data"]) or 10
    pages = -(-total // per)
    if len(sys.argv) > 1:
        pages = min(pages, int(sys.argv[1]))
    items = list(first["scholarships"]["data"])
    for p in range(2, pages + 1):
        try:
            items += page_data(f.get(f"{BASE}/scholarships?page={p}"))["scholarships"]["data"]
        except (HTTPError, KeyError) as e:
            print("page", p, "failed:", e)
        if p % 20 == 0:
            print(f"page {p}/{pages}: {len(items)} items")
    records, rejected = [], []
    # universities whose own scholarship pages are collected directly (src_uq.py): their awards come from there, once
    direct = {"the university of queensland": "uq"}  # ANU stays here: its own site's robots.txt disallows the pages that list its awards
    items = [s for s in items if clean(((s.get("organisations") or [{}])[0]).get("name") or "").lower() not in direct]
    for s in items:
        r = convert(s)
        bad = check(r)
        (rejected if bad else records).append(r if not bad else {"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
    write(SOURCE, META, records, rejected)
    print(f"listed {total}, read {len(items)}, fetched {f.fetched} pages")


if __name__ == "__main__":
    main()

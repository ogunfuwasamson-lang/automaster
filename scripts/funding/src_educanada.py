"""EduCanada's scholarship list (Government of Canada, educanada.ca): every programme in the data file its own search
page reads (assets/forms/data.json under /scholarships-bourses/, which robots.txt allows): the programme and its link,
the organisation, who may apply (Canadians, non-Canadians or both), the applicant profile and the eligible countries.
Programmes for institutions only are left out. Programmes only for Canadians are labelled domestic.
Usage: python3 -I src_educanada.py
"""
import json
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Fetcher, category_of, check, clean, iso, record, write

SOURCE = "educanada"
DATA = "https://www.educanada.ca/scholarships-bourses/assets/forms/data.json"
PAGE = "https://www.educanada.ca/scholarships-bourses/search-scholarships-rechercher-bourses.aspx?lang=eng"
META = {"name": "EduCanada scholarships (Government of Canada)", "url": PAGE, "publisher": "Global Affairs Canada (EduCanada)", "source_type": "database",
        "country": "CA", "terms": "robots.txt allows /scholarships-bourses/; the data file the search page itself reads"}


def main():
    f = Fetcher(delay=1.5)
    raw = f.get(DATA)
    items = json.loads(raw.lstrip("\ufeff"))["data"]
    records, rejected = [], []
    for x in items:
        prof = x.get("profile") if isinstance(x.get("profile"), list) else [x.get("profile")]
        if all((p or "").lower().startswith("institution") for p in prof):
            continue  # funding for institutions, not for a student or researcher
        a = BeautifulSoup(x.get("program") or "", "lxml").select_one("a[href]")
        name = clean(a.get_text(" ", strip=True)) if a else clean(re.sub(r"<[^>]+>", "", x.get("program") or ""))
        url = a["href"] if a and a["href"].startswith("http") else PAGE
        cit = x.get("citizenship") if isinstance(x.get("citizenship"), list) else [x.get("citizenship")]
        countries = x.get("country") if isinstance(x.get("country"), list) else [x.get("country")]
        codes = sorted({iso(c) for c in countries if c and iso(c)})
        noncanadian = any((c or "").lower().startswith("non") for c in cit)
        canadians_only = not noncanadian
        everywhere = len(codes) >= 200
        r = record(
            SOURCE, re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")[:80],
            name=name, url=url, apply_url=url, source_url=DATA,
            sponsor=clean(x.get("organization")), provider_type="government" if re.search(r"government|canada|affairs|council", x.get("organization") or "", re.I) else "other",
            provider_country="CA",
            host_countries=(codes if canadians_only and not everywhere else ["CA"]),
            levels=["master", "phd", "postdoc"] if any("student" in (p or "").lower() for p in prof) else ["postdoc"],
            fields=["any"],
            nationalities=["CA"] if canadians_only else ([] if everywhere else codes),
            domestic_only=canadians_only, intl_eligible=noncanadian,
            category=category_of(name),
            application_mode="direct",
            description=f"{name}, from {clean(x.get('organization'))}, for {', '.join(c for c in cit if c)} ({', '.join(p for p in prof if p)}).",
            language="en",
            details={"citizenship": cit, "profile": prof, "countries_listed": len(codes)},
            evidence={"name": name, "provider": clean(x.get("organization"))},
            review_state="auto_verified",
        )
        bad = check(r, raw)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

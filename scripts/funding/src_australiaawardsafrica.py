"""Australia Awards in Africa (australiaawardsafrica.org, run for the Australian Government's DFAT): the masters
scholarships and short courses for African candidates, from the program's own site. DFAT's own site refuses automated
requests, so the program's Africa site, which states the same awards, is the source. robots.txt disallows nothing.
Usage: python3 -I src_australiaawardsafrica.py
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REGIONS, Fetcher, check, html_text, parse_date, record, write

SOURCE = "australiaawardsafrica"
BASE = "https://australiaawardsafrica.org"
META = {"name": "Australia Awards in Africa", "url": f"{BASE}/awards/types-of-awards/", "publisher": "Australian Government (DFAT), Australia Awards in Africa",
        "source_type": "database", "country": "AU", "terms": "robots.txt: Disallow (nothing); dfat.gov.au refuses automated requests, so the program's own Africa site is read"}


def main():
    f = Fetcher(delay=1.5)
    types_url = f"{BASE}/awards/types-of-awards/"
    page = html_text(f.get(types_url)) or ""
    short = html_text(f.get(f"{BASE}/awards/short-courses/")) or ""
    text = f"{page}\n{short}"
    opens = re.search(r"The next round of applications will open from (\d{1,2} [A-Z][a-z]+ 20\d{2})", page)
    areas = re.search(r"The priority areas of study for eligible African countries in this application round are:\s*(.{0,400}?)(?:Short Courses Awards|$)", page)
    masters = re.search(r"Scholarships for masters studies in Australia are offered to eligible African candidates for postgraduate studies", page)
    records, rejected = [], []
    common = dict(sponsor="Australian Government (DFAT), Australia Awards", provider_type="government", provider_country="AU", host_countries=["AU"],
                  nationalities=REGIONS["africa"], regions=["africa"], domestic_only=False, intl_eligible=True, language="en")
    r = record(
        SOURCE, "masters",
        name="Australia Awards Scholarships (Africa): masters study in Australia",
        url=types_url, apply_url=f"{BASE}/awards/apply/", source_url=types_url,
        levels=["master"], fields=["agriculture", "natural_sciences", "engineering", "health", "social_sciences", "education"] if areas else ["any"],
        category="scholarship", opens_on=parse_date(opens.group(1)) if opens else None, application_mode="direct",
        description=masters.group(0) + "." if masters else None,
        eligibility="Eligible African candidates; each round names its eligible countries and priority areas when it opens.",
        details={"priority_areas": re.sub(r"\s+", " ", areas.group(1)).strip() if areas else None, "next_round_opens": opens.group(1) if opens else None,
                 "country_list": "published with each round on the program's apply page"},
        evidence={k: v for k, v in {"name": masters.group(0) if masters else None, "opens": opens.group(0) if opens else None}.items() if v},
        review_state="auto_verified", **common)
    rejected_or = check(r, text)
    (rejected if rejected_or else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": rejected_or} if rejected_or else r)
    intro = re.search(r"Australia Awards Africa Short Courses \(AASC\) are offered annually on specific topics related to key development challenges", text)
    if intro:
        s = record(
            SOURCE, "short-courses",
            name="Australia Awards Africa Short Courses (AASC)",
            url=f"{BASE}/awards/short-courses/", source_url=f"{BASE}/awards/short-courses/",
            levels=[], fields=["any"], category="grant", application_mode="direct",
            description=intro.group(0) + ", delivered in Australia, Africa, online or across these.",
            details={"kind": "professional short course"}, evidence={"name": intro.group(0)}, review_state="auto_verified", **common)
        bad = check(s, text)
        (rejected if bad else records).append({"source_ref": s["source_ref"], "name": s["name"], "problems": bad} if bad else s)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

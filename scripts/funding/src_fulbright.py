"""Fulbright for non-US citizens (foreign.fulbrightonline.org, US Department of State): each country's Foreign Student
Program, run by its Fulbright commission or the US embassy, with that office's own website and contact, and each
country's Foreign Language Teaching Assistant (FLTA) program where it has one. The country list and each country's
details come from the site's own country pages (/apply?country=...); robots.txt disallows only system folders.
Usage: python3 -I src_fulbright.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, check, clean, iso, record, write)

SOURCE = "fulbright"
BASE = "https://foreign.fulbrightonline.org"
META = {"name": "Fulbright Foreign Student and FLTA programs, by country", "url": f"{BASE}/apply", "publisher": "US Department of State (Fulbright Program)",
        "source_type": "database", "country": "US", "terms": "robots.txt disallows system folders only; the site's own country pages"}
SPONSOR = "US Department of State (Fulbright Program), through the country's Fulbright commission or US embassy"


def countries(f):
    s = BeautifulSoup(f.get(f"{BASE}/apply"), "lxml")
    out = []
    for o in s.select("#_ci-country-dropdown option[value]"):
        if o["value"]:
            label = clean(o.get_text(" ", strip=True))
            out.append({"id": o["value"], "label": label.rstrip(" *"), "flta": label.endswith("*")})
    return out


def details(html):
    """the country block: region, offices, websites and emails, split into the student program and the FLTA program."""
    s = BeautifulSoup(html, "lxml")
    mod = s.select_one("._ci-module")
    if not mod:
        return None
    sel = mod.select_one("select")
    if sel:
        sel.decompose()
    text = clean(mod.get_text(" | ", strip=True)) or ""
    text = re.sub(r"^.*?- Country/Area has FLTA program \|\s*", "", text)
    main, _, flta = text.partition("FLTA Information")
    links = [(clean(a.get_text(" ", strip=True)), a["href"].strip()) for a in mod.select("a[href]")
             if re.match(r"^https?://[^\s]+$", a["href"].strip())]  # a malformed link is left out, never kept as the award's address
    region = re.search(r"Region: \| ([^|]+)", main)
    office = re.search(r"Address\(es\): \| (.+?) \| Website", main)
    return {"text": text, "main": main, "flta": flta, "region": clean(region.group(1)) if region else None,
            "office": clean(office.group(1).replace(" | ", ", ")) if office else None,
            "student_links": [u for t, u in links if u in main and not re.search(r"flta|language-teaching", u, re.I)],
            "flta_links": [u for t, u in links if u in flta or re.search(r"flta|language-teaching", u, re.I)],
            "student_emails": sorted(set(EMAIL.findall(main))), "flta_emails": sorted(set(EMAIL.findall(flta)))}


def build(c, d, page_url):
    code = iso(c["label"])
    out = []
    site = (d["student_links"] or [None])[0]
    out.append(record(
        SOURCE, f"fsp/{c['id']}",
        name=f"Fulbright Foreign Student Program: {c['label']}",
        url=site or page_url,
        apply_url=site,
        source_url=page_url,
        sponsor=SPONSOR,
        provider_type="government",
        provider_country="US",
        host_countries=["US"],
        levels=["master", "phd"],
        fields=["any"],
        nationalities=[code] if code else [],
        domestic_only=False,
        intl_eligible=True,
        category="scholarship",
        application_mode="direct",
        description=f"Fulbright grants for citizens of {c['label']} to study for a graduate degree, or do research, in the United States. "
                    "Applications go to the Fulbright commission or US embassy in the applicant's country, which sets the deadline and terms.",
        contact_emails=d["student_emails"],
        language="en",
        details={"region": d["region"], "office": d["office"], "websites": d["student_links"], "country_page": page_url},
        evidence={"name": c["label"], **({"website": site} if site else {})},
        review_state="auto_verified" if code else "needs_review",
    ))
    if c["flta"] or d["flta"].strip(" |"):
        flta_site = (d["flta_links"] or [None])[0]
        lang = re.search(r"Address\(es\): \| \(([^)]+)\)", d["flta"])  # "(Hausa)" right after the label, not the label's own "(es)"
        out.append(record(
            SOURCE, f"flta/{c['id']}",
            name=f"Fulbright Foreign Language Teaching Assistant (FLTA) Program: {c['label']}",
            url=flta_site or page_url,
            apply_url=flta_site,
            source_url=page_url,
            sponsor=SPONSOR,
            provider_type="government",
            provider_country="US",
            host_countries=["US"],
            levels=[],
            fields=["education", "arts_humanities"],
            nationalities=[code] if code else [],
            domestic_only=False,
            intl_eligible=True,
            category="assistantship",
            application_mode="direct",
            description=f"For young teachers of {lang.group(1) if lang else 'their language'} from {c['label']}: a year at a US college or university "
                        "teaching their language while taking courses, through the Fulbright FLTA program.",
            contact_emails=d["flta_emails"],
            language="en",
            details={"region": d["region"], "languages": lang.group(1) if lang else None, "websites": d["flta_links"], "country_page": page_url},
            evidence={"name": c["label"], **({"website": flta_site} if flta_site else {})},
            review_state="auto_verified" if code else "needs_review",
        ))
    return out


def main():
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    for c in countries(f):
        page_url = f"{BASE}/apply?country={c['id']}"
        try:
            d = details(f.get(page_url))
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": c["id"], "name": c["label"], "problems": [str(e)]})
            continue
        if not d:
            continue
        for r in build(c, d, page_url):
            bad = check(r, d["text"])
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Prodigy Finance (prodigyfinance.com): its international student loans, one record per university school or college it
lends for, from its own pages listed in its sitemap: the starting interest rate, the courses it supports, and where
the school is. Prodigy lends to international students without a guarantor or collateral; the record says what its
page says and links the lender's own eligibility. robots.txt allows everything but admin folders.
Usage: python3 -I src_prodigy.py [max_pages]
"""
import json
import os
import re
import subprocess
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, Blocked, Fetcher, HTTPError, check, clean, fields_in, iso, levels_in, norm_for_match, record, sections, write

SOURCE = "prodigy"
BASE = "https://prodigyfinance.com"
META = {"name": "Prodigy Finance international student loans, by school", "url": f"{BASE}/student-loans/", "publisher": "Prodigy Finance",
        "source_type": "database", "country": None, "terms": "robots.txt: Allow / (admin folders disallowed); the lender's own school pages from its sitemap"}
SKIP = {"resources", "courses", "legal", "student-loans", "about-us", "careers", "press", "social-impact", "request-a-school", "blog", "en", "fr", "es"}
DEGREE = re.compile(r"\b(MBA|EMBA|MS|MSc|MA|MEng|MPH|MPA|MFA|LLM|JD|PhD|MArch|MBA|Master|Masters|Master's|Doctor|DBA|MiM|MFin|MPP)\b")


def name_of_slug(slug):
    small = {"of", "and", "the", "at", "in", "for", "de", "la"}
    return " ".join(w if w in small else w.capitalize() for w in slug.split("-"))


def universities_by_name():
    """university name -> country, from the world universities list in the registry data (scripts/hed's registry-data branch)."""
    try:
        subprocess.run(["git", "fetch", "-q", "origin", "registry-data"], cwd=REPO, check=True, timeout=120)
        raw = subprocess.run(["git", "show", "FETCH_HEAD:raw/hipo-world.json"], cwd=REPO, capture_output=True, check=True, timeout=120).stdout
    except (subprocess.SubprocessError, OSError):
        return {}
    out = {}
    for u in json.loads(raw):
        out.setdefault(norm_for_match(u.get("name")), u.get("alpha_two_code"))
    return out


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    where = universities_by_name()
    index = f.get(f"{BASE}/sitemap-index.xml")
    urls = []
    for sm in re.findall(r"<loc>([^<]+)</loc>", index):
        for u in re.findall(r"<loc>([^<]+)</loc>", f.get(sm)):
            parts = u.replace(BASE, "").strip("/").split("/")
            if len(parts) == 2 and parts[0] not in SKIP:
                urls.append(u)
    urls = sorted(set(urls))[:limit] if limit else sorted(set(urls))
    records, rejected = [], []
    for i, url in enumerate(urls, 1):
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": url, "name": None, "problems": [str(e)]})
            continue
        s = BeautifulSoup(html, "lxml")
        for t in s(["script", "style", "noscript"]):
            t.decompose()
        main_el = s.select_one("main") or s
        text = clean((s.body or s).get_text(" ", strip=True)) or ""  # the rate banner sits outside <main>
        school_slug, division_slug = url.replace(BASE, "").strip("/").split("/")
        school = name_of_slug(school_slug)
        division = name_of_slug(division_slug)  # the page's h1 is a banner; its breadcrumb names the school in lower case
        rate = re.search(r"(Master.s|MBA|Undergraduate|Bachelor.s)?\s*loans starting from ([\d.]+)%\s*\*?\s*interest rate", text, re.I)
        example = re.search(r"[^.]{0,40}total credit amount of [A-Z]{3} [\d,]+ repayable over \d+ months at a [^.]{0,160}\.", text)
        secs = sections(s, within=main_el)
        courses_text = next((t for h, t in secs if h and re.search(r"courses we support", h, re.I) and t), "") or ""
        courses = [c for c in (clean(x) for x in courses_text.split("\n")) if c and len(c) < 120 and DEGREE.search(c)][:40]
        region = re.search(r"\bRegion\s+([^|]{2,80}?)\s+Climate\b", text)
        country = (iso(region.group(1).split(",")[-1].strip()) if region else None) or where.get(norm_for_match(school))
        no_cosigner = re.search(r"There is no need to provide guarantors, collateral, o[r]? [^.]{0,60}", text)
        r = record(
            SOURCE, f"{school_slug}/{division_slug}",
            name=f"Prodigy Finance loan: {division}, {school}" if school.lower() not in division.lower() else f"Prodigy Finance loan: {division}",
            url=url, apply_url=f"{BASE}/student-loans/", source_url=url,
            sponsor="Prodigy Finance", provider_type="lender", institution=school,
            host_countries=[country] if country else [],
            programmes=courses, levels=sorted(set(levels_in(" ".join(courses))) & {"bachelor", "master", "phd"}) or ["master"],
            fields=sorted(set(fields_in(" ".join(courses)))), nationalities=[], domestic_only=False, intl_eligible=True,
            category="loan", application_mode="direct",
            description=f"Prodigy Finance lends to international students at {division} ({school}) for the courses listed"
                        f"{' from ' + rate.group(2) + '% interest' if rate else ''}. Check the lender's site for your nationality and loan terms.",
            language="en",
            details={"rate_from_percent": float(rate.group(2)) if rate else None, "rate_text": clean(rate.group(0)) if rate else None,
                     "representative_example": clean(example.group(0)) if example else None,
                     "no_guarantor": bool(no_cosigner), "school_slug": school_slug},
            evidence={k: v for k, v in {"name": division, "rate": clean(rate.group(0)) if rate else None, "no_guarantor": clean(no_cosigner.group(0)) if no_cosigner else None,
                                        "course": courses[0] if courses else None}.items() if v},
            review_state="auto_verified" if (rate or courses) else "needs_review",
        )
        bad = check(r, text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 100 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"pages {len(urls)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

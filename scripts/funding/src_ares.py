"""ARES International Training Scholarships (Académie de recherche et d'enseignement supérieur, Wallonia-Brussels
Federation, Belgian development cooperation): scholarships for a specialised bachelor's, a specialised master's or a
continuing education course in Belgium, for permanent residents working in its 32 partner countries (21 in Africa).
One record per programme in the current call, from the call's own page: the programmes, the eligible countries, the
deadline, whether the call is open, and what the scholarship includes. Each programme's own page on ares-ac.be adds
its institution and description where it states them. robots.txt (Drupal's standard file) allows these pages.
Usage: python3 -I src_ares.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, check, clean, fields_in, html_text, iso, parse_date, record, write

SOURCE = "ares"
BASE = "https://www.ares-ac.be"
CALL = f"{BASE}/en/international-training-scholarships-2027-2028"
META = {"name": "ARES International Training Scholarships", "url": CALL, "publisher": "ARES (Wallonia-Brussels Federation, Belgian development cooperation)",
        "source_type": "government", "country": "BE", "terms": "robots.txt (Drupal standard) allows the pages; the call page and each programme's page"}
NAMES = {"Ivory Coast": "CI", "DR Congo": "CD", "Palestine": "PS", "Vietnam": "VN", "Tanzania": "TZ", "Bolivia": "BO"}
INSTITUTION = re.compile(r"\b(Université|University|UCLouvain|ULiège|ULB|UMONS|UNamur|Haute[- ]École|HE[A-Z][\w-]*|Gembloux|Institut)\b[^\n]{0,120}")


def lines_of(html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    for t in main(["script", "style", "svg"]):
        t.decompose()
    return [clean(x) for x in main.get_text("\n", strip=True).split("\n") if clean(x)], main


def main():
    f = Fetcher(delay=2.0)
    html = f.get(CALL)
    lines, main_el = lines_of(html)
    text = html_text(html) or ""
    closed = re.search(r"The \d{4}-\d{4} scholarship call for applications is closed", text)
    next_call = re.search(r"Next call: ([A-Z][a-z]+ 20\d{2})", text)
    deadline_m = re.search(r"Deadline: (?:[A-Z][a-z]+day )?(\d{1,2} [A-Z][a-z]+ 20\d{2})", text)
    # the countries, region by region (": Benin, Burkina Faso, ... and Zimbabwe."), up to the next heading
    names = []
    if "Eligible countries" in lines:
        for x in lines[lines.index("Eligible countries") + 1:]:
            if x.startswith("Duration"):
                break
            if x.startswith(": "):
                names += [n.strip(" .") for n in re.split(r", | and ", x[2:].rstrip(".")) if n.strip(" .")]
    codes = sorted({NAMES.get(n) or iso(n) for n in names if NAMES.get(n) or iso(n)})
    includes = []
    if "The scholarship includes:" in lines:
        for x in lines[lines.index("The scholarship includes:") + 1:]:
            if x.startswith("Call details"):
                break
            includes.append(x)
    covers = sorted({k for k, rx in {"travel": r"travel", "stipend": r"subsistence", "visa": r"visa", "tuition": r"tuition", "insurance": r"insurance"}.items()
                     if any(re.search(rx, x, re.I) for x in includes)})
    who = re.search(r"Be a permanent resident and work in one of the 32 eligible countries", re.sub(r"\s+", " ", text))
    items = [(a.get_text(" ", strip=True), a["href"]) for a in main_el.select('a[href^="/node/"]')]
    records, rejected = [], []
    for title, href in items:
        url = BASE + href
        # the programme's own page adds its institution and description; every other fact is on the call page, so a
        # programme page that can't be fetched (ARES drops connections through some networks) leaves those two out
        try:
            page = f.get(url)
        except (HTTPError, Blocked):
            page = ""
        plines, _ = lines_of(page) if page else ([], None)
        inst = next((m.group(0) for x in plines[:40] for m in [INSTITUTION.search(x)] if m), None)
        about = next((x for x in plines if len(x) > 150), None)
        level = "bachelor" if re.search(r"bachelier|bachelor", title, re.I) else "other" if re.search(r"certificat|continuing", title, re.I) else "master"
        continuing = level == "other"
        r = record(
            SOURCE, href.split("/")[-1],
            name=f"ARES International Training Scholarship: {title}", url=url, apply_url=CALL, source_url=CALL,
            sponsor="ARES (Wallonia-Brussels Federation)", provider_type="government", provider_country="BE", institution=inst,
            host_countries=["BE"], programmes=[title], levels=[] if continuing else [level], fields=fields_in(f"{title} {about or ''}") or ["any"],
            nationalities=codes, domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
            full_funding=None if continuing else (True if {"tuition", "stipend", "travel"} <= set(covers) else None),
            covers=[c for c in covers if not (continuing and c in ("tuition", "visa"))],
            deadline=parse_date(deadline_m.group(1)) if deadline_m else None, status="closed" if closed else None,
            eligibility=who.group(0) if who else None, description=about,
            contact_emails=["scholarships-cooperation@ares-ac.be"] if "scholarships-cooperation@ares-ac.be" in text else [],
            language="fr" if re.search(r"\b(de|en|des)\b", title) and not re.search(r"\b(in|and|of)\b", title) else "en",
            details={k: v for k, v in {"includes": includes or None, "next_call": next_call.group(1) if next_call else None, "eligible_countries": names,
                                       "continuing_education": continuing or None,
                                       "note": "tuition and visa costs are included for bachelor's and master's programmes only" if continuing else None}.items() if v},
            evidence={k: v for k, v in {"name": title, "deadline": deadline_m.group(0) if deadline_m else None, "status": closed.group(0) if closed else None,
                                        "who": who.group(0) if who else None}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, f"{text}\n{html_text(page) or ''}" if page else text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"programmes {len(items)}, kept {len(records)}, rejected {len(rejected)}, countries {len(codes)} of {len(names)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

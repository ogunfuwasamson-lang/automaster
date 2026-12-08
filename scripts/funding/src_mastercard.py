"""The Mastercard Foundation Scholars Program: one record per partner institution, since each partner runs its own
admissions, selection and deadlines. The partners come from the Foundation's own list (the data file its "Where to
apply" page loads, /assets/json/institution.json: country, levels of study, whether admissions are open); each
partner's page on mastercardfdn.org gives its description, admissions status, level, city and website. Who the
programme is for and what it covers are quoted from the programme's own page. robots.txt allows everything but
/quarry/.
Usage: python3 -I src_mastercard.py
"""
import json
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REGIONS, Blocked, Fetcher, HTTPError, check, clean, html_text, iso, record, write

SOURCE = "mastercard"
BASE = "https://mastercardfdn.org"
PROGRAM = f"{BASE}/en/what-we-do/our-programs/mastercard-foundation-scholars-program/"
META = {"name": "Mastercard Foundation Scholars Program partners", "url": f"{PROGRAM}where-to-apply/", "publisher": "Mastercard Foundation",
        "source_type": "database", "country": "CA", "terms": "robots.txt allows everything but /quarry/; the partner list is the data file the site's own page loads"}
COVERS = {"tuition": r"tuition", "housing": r"accommodation", "books": r"books", "travel": r"air ticket", "mentoring": r"mentoring|counselling"}


def shared(f):
    """what every partner's record shares, in the programme page's own words."""
    text = html_text(f.get(PROGRAM)) or ""
    who = re.search(r"committed over [\d,]+ scholarships for young African leaders", text)
    covers = re.search(r"Financial support includes, but is not limited to, tuition fees, accommodation, books and other academic materials, mentoring, "
                       r"counselling, leadership development, and a return air ticket", text)
    return {"text": text, "who": who.group(0) if who else None, "covers": covers.group(0) if covers else None}


def partner(f, item):
    """one partner's facts from its own page on the Foundation's site."""
    listing = item.get("__listing") or {}
    url = BASE + listing.get("slug", "")
    html = f.get(url)
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    lines = [clean(x) for x in main.get_text("\n", strip=True).split("\n") if clean(x)]

    def after(label):
        return lines[lines.index(label) + 1] if label in lines and lines.index(label) + 1 < len(lines) else None

    site = next((a["href"] for a in main.select("a[href]") if a["href"].startswith("http") and "mastercardfdn" not in a["href"]
                 and re.search(r"website", a.get_text(" ", strip=True), re.I)), None)
    title = clean(listing.get("title"))
    about = next((x for x in lines if len(x) > 120), None)
    return {"url": url, "title": title, "admissions": after("Admissions"), "level": after("Level of study"), "countries": after("Countries"),
            "city": after("City"), "site": site, "about": about, "text": html_text(html) or ""}


def main():
    f = Fetcher(delay=1.5)
    sh = shared(f)
    # the file lists each partner in English and in French: the English entries are read
    items = [x for x in json.loads(f.get(f"{BASE}/assets/json/institution.json", cache=False)) if x.get("__languageCode") == "en"]
    records, rejected = [], []
    for item in items:
        ref = item.get("slug")
        try:
            p = partner(f, item)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        fields = item.get("fields") or {}
        hosts = sorted({iso(c.get("name")) for c in (fields.get("country") or []) if c and iso(c.get("name"))})
        if not hosts and p["countries"]:  # the data file leaves some empty; the partner's page names them
            hosts = sorted({iso(x.strip()) for x in p["countries"].split(",") if iso(x.strip())})
        levels = [lv for lv, on in (("bachelor", fields.get("level_of_study_undergraduate")), ("master", fields.get("level_of_study_postgraduate"))) if on]
        window = (fields.get("application_window") or "").lower()
        status = {"open": "open", "closed": "closed"}.get(window)
        covers = sorted(k for k, rx in COVERS.items() if sh["covers"] and re.search(rx, sh["covers"], re.I))
        r = record(
            SOURCE, ref,
            name=f"Mastercard Foundation Scholars Program at {p['title']}", url=p["url"], apply_url=p["site"] or p["url"], source_url=p["url"],
            sponsor="Mastercard Foundation", provider_type="foundation", provider_country="CA", institution=p["title"],
            host_countries=hosts, levels=levels, fields=["any"], regions=["africa"], nationalities=REGIONS["africa"],
            domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
            full_funding=True if sh["covers"] else None, covers=covers, status=status,
            eligibility=sh["who"], description=p["about"], language="en",
            details={k: v for k, v in {"partner_website": p["site"], "city": p["city"] or (item.get("__listing") or {}).get("city"),
                                       "admissions": p["admissions"], "level_of_study": p["level"],
                                       "disability_focus": fields.get("circumstances_disability") or None,
                                       "refugees_and_displaced": fields.get("circumstances_refugees_displaced_persons") or None,
                                       "covers_text": sh["covers"], "note": "each partner sets its own deadline and admission requirements"}.items() if v},
            evidence={k: v for k, v in {"name": p["title"], "status": f"Admissions {p['admissions']}" if p["admissions"] else None,
                                        "who": sh["who"], "covers": sh["covers"]}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, f"{p['text']}\n{sh['text']}")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"partners {len(items)}, kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

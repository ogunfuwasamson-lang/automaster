"""Study in NL (Nuffic, for the Dutch government): the NL Scholarship, one record per participating Dutch institution
(each sets its own fields and closing dates and links its own NL Scholarship page from Study in NL's list), and the
MENA Scholarship Programme (MSP), one record per country (each has its own page: who may apply, the priority themes,
the courses on offer). Pages are listed in Study in NL's own sitemap; robots.txt disallows only the search and its
filters, which are never read.
Usage: python3 -I src_studyinnl.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup
from requests.utils import requote_uri

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REGIONS, Blocked, Fetcher, HTTPError, check, clean, html_text, iso, record, write

SOURCE = "studyinnl"
BASE = "https://www.studyinnl.org"
NL = f"{BASE}/finances/nl-scholarship"
MSP = f"{BASE}/finances/mena-scholarship-programme-msp"
META = {"name": "Study in NL: the NL Scholarship and the MENA Scholarship Programme", "url": NL, "publisher": "Nuffic (for the Dutch Ministry of Education and the Ministry of Foreign Affairs)",
        "source_type": "government", "country": "NL", "terms": "robots.txt disallows only the search and its filters; pages from the site's own sitemap"}
EEA = sorted(set(REGIONS["eu"]) | {"IS", "LI", "NO"})


def main_of(html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    for t in main(["script", "style", "svg", "nav"]):
        t.decompose()
    return main


def nl_scholarship(f):
    html = f.get(NL)
    main = main_of(html)
    text = html_text(html) or ""
    amount = re.search(r"The scholarship amounts to € ?5,000\. You will receive this in the first year of your studies\.", text)
    open_m = re.search(r"The application period for the (\d{4}-\d{4}) academic year is currently open", text)
    who = re.search(r"The NL Scholarship is meant for international students from outside the European Economic Area \(EEA\) who want to do their bachelor’s or master’s in the Netherlands", text)
    out = []
    for a in main.select("a[href]"):
        name, href = clean(a.get_text(" ", strip=True)), requote_uri(a["href"].strip())
        if not name or not href.startswith("http") or "studyinnl" in href or "nuffic" in href or len(name) < 6 or re.search(r"code of conduct|youtube|cookie", name, re.I):
            continue
        r = record(
            SOURCE, f"nl:{name}",
            name=f"NL Scholarship at {name}", url=NL, apply_url=href, source_url=NL,
            sponsor="Dutch Ministry of Education, Culture and Science, with the participating institutions", provider_type="government",
            provider_country="NL", institution=name, host_countries=["NL"], levels=["bachelor", "master"], fields=["any"],
            nationalities_excluded=EEA, domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
            amount_min=5000, amount_max=5000, currency="EUR", amount_period="one_off", amount_note="€5,000 in the first year (not full tuition)",
            status="open" if open_m else None, eligibility=who.group(0) if who else None, language="en",
            description="Each participating institution sets the fields of study and the closing dates on its own NL Scholarship page.",
            details={k: v for k, v in {"academic_year": open_m.group(1) if open_m else None, "institution_page": href}.items() if v},
            evidence={k: v for k, v in {"name": name, "amount": amount.group(0) if amount else None, "status": open_m.group(0) if open_m else None,
                                        "who": who.group(0) if who else None}.items() if v},
            review_state="auto_verified",
        )
        out.append((r, text))
    return out


def msp(f):
    sitemap = f.get(f"{BASE}/sitemap.xml", cache=False)
    pages = sorted(set(re.findall(r"<loc>(" + re.escape(MSP) + r"/msp-[a-z-]+)</loc>", sitemap)))
    out = []
    for url in pages:
        try:
            html = f.get(url)
        except (HTTPError, Blocked):
            continue
        main = main_of(html)
        text = html_text(html) or ""
        h1 = main.select_one("h1")
        title = clean(h1.get_text(" ", strip=True)) if h1 else None
        country = clean(re.sub(r"^MSP\s+", "", title or ""))
        code = iso(country)
        lead = re.search(r"The MENA Scholarship Programme offers [^.]+\.", text)
        count = re.search(r"A limited number of approximately (\d+) scholarships a year", text)
        age = re.search(r"(\d{2}) to (\d{2}) years old", text)
        courses = sorted({clean(a.get_text(" ", strip=True)) for a in main.select("a[href]") if a["href"].startswith("http") and "studyinnl" not in a["href"]
                          and clean(a.get_text(" ", strip=True)) and not re.match(r"^(https?://|www\.)", a.get_text(strip=True)) and len(a.get_text(strip=True)) > 12})
        r = record(
            SOURCE, f"msp:{url.rsplit('/', 1)[-1]}",
            name=f"MENA Scholarship Programme (MSP): {country}" if country else None, url=url, apply_url=url, source_url=url,
            sponsor="Dutch Ministry of Foreign Affairs (Shiraka programme), managed by Nuffic", provider_type="government", provider_country="NL",
            host_countries=["NL"], levels=[], fields=["any"], nationalities=[code] if code else [], domestic_only=False, intl_eligible=True,
            category="scholarship", application_mode="direct", eligibility=lead.group(0) if lead else None, language="en",
            requirements={k: v for k, v in {"min_age": int(age.group(1)) if age else None, "max_age": int(age.group(2)) if age else None,
                                            "work": "living and working in the country, in one of the programme's priority areas, with an employer statement"}.items() if v},
            awards_count=int(count.group(1)) if count else None,
            description="Short training courses at Dutch institutions for professionals (not students), in the country's priority themes.",
            details={k: v for k, v in {"courses": courses[:60] or None, "for": "professionals; applications from students are not considered"}.items() if v},
            evidence={k: v for k, v in {"name": title, "who": lead.group(0) if lead else None, "awards": count.group(0) if count else None}.items() if v},
            review_state="auto_verified",
        )
        out.append((r, text))
    return out


def main():
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    for collect in (nl_scholarship, msp):
        try:
            items = collect(f)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": collect.__name__, "name": None, "problems": [str(e)]})
            continue
        for r, text in items:
            bad = check(r, text)
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

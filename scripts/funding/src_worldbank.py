"""The Joint Japan/World Bank Graduate Scholarship Program (JJ/WBGSP), for nationals of eligible developing countries:
one record per participating master's programme, since the scholarship is only for students admitted to one of them.
The programmes come from the World Bank's own list for the current year's applications, the eligible countries from
its country list, and what the scholarship provides and the two application windows from the programme's page.
robots.txt allows these pages.
Usage: python3 -I src_worldbank.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, check, clean, fields_in, html_text, iso, parse_date, record, write

SOURCE = "worldbank"
BASE = "https://www.worldbank.org/en/programs/scholarships"
MAIN = f"{BASE}/jj-wbgsp"
PROGRAMS = f"{BASE}/brief/jjwbgsp-participating-programs"
COUNTRIES = f"{BASE}/brief/countries-eligible-for-jjwbgsp-scholarship"
META = {"name": "Joint Japan/World Bank Graduate Scholarship Program (JJ/WBGSP)", "url": MAIN, "publisher": "World Bank (funded by the Government of Japan)",
        "source_type": "government", "country": "US", "terms": "robots.txt allows the scholarship pages"}
# the World Bank's own names for some countries
NAMES = {"Congo, Dem. Rep.": "CD", "Congo, Rep.": "CG", "Egypt, Arab Rep.": "EG", "The Gambia": "GM", "Kyrgyz Republic": "KG", "Lao PDR": "LA",
         "São Tomé and Principe": "ST", "St Lucia": "LC", "St Vincent and the Grenadines": "VC", "Syrian Arab Republic": "SY",
         "West Bank and Gaza": "PS", "Yemen, Republic of": "YE", "Kosovo": "XK", "Côte d'Ivoire": "CI", "Cabo Verde": "CV", "Timor-Leste": "TL"}
# where each university is (its own location; the list names the universities, not their countries)
WHERE = {"Australian National University": "AU", "Brandeis University": "US", "Columbia University": "US", "Erasmus University": "NL",
         "IHE Delft": "NL", "Johns Hopkins University": "US", "Keio University": "JP", "KIT (Royal Tropical Institute)": "NL",
         "London School of Economics": "GB", "National Graduate Institute for Policy Studies": "JP", "Saitama University": "JP", "SOAS": "GB",
         "Stanford University": "US", "University of California-Berkeley": "US", "Université Clermont-Auvergne": "FR",
         "Université Félix Houphouët-Boigny": "CI", "University of Leeds": "GB", "University of Oxford": "GB", "University of Tokyo": "JP",
         "University of Tsukuba": "JP", "Williams College": "US", "Yale University": "US", "Yokohama National University": "JP"}


def body_lines(html):
    s = BeautifulSoup(html, "lxml")
    body = s.select_one(".lp-body-content") or s.select_one("main") or s
    for t in body(["script", "style", "svg"]):
        t.decompose()
    return [clean(x) for x in body.get_text("\n", strip=True).split("\n") if clean(x)]


def programmes(lines):
    """(university, school or unit, programme) in the list's order. A line ending in ':' names a school within the
    university; the lines after a '— ... Specializations' line are that programme's specialisations, not programmes."""
    out, uni, unit, spec = [], None, None, False
    i = lines.index("2027") + 1 if "2027" in lines else 0
    while i < len(lines):
        x = lines[i]
        if x.startswith("col-") or x == "Related Content":
            break
        m = re.match(r"^(\d+)\.\s*(.*)$", x)
        if m:
            name = m.group(2)
            if not name and i + 1 < len(lines):
                i += 1
                name = lines[i]
            uni, unit, spec = name, None, False
        elif x.endswith(":"):
            unit, spec = x.rstrip(":").strip(), False
        elif x.startswith("—"):
            spec = True
        elif not spec and uni:
            out.append((uni, unit, x))
        i += 1
    return out


def host_of(uni):
    return next((code for name, code in WHERE.items() if uni.startswith(name) or name in uni), None)


def main():
    f = Fetcher(delay=1.5)
    main_html = f.get(MAIN)
    main_text = html_text(main_html) or ""
    provides = re.search(r"A JJ/WBGSP scholarship provides tuition, a monthly living stipend, round-trip airfare, health insurance, and travel allowance", main_text)
    w1 = re.search(r"Application Window #1 from (January \d{1,2}) to (February \d{1,2}, 20\d{2})", main_text)
    w2 = re.search(r"Application Window #2 from (March \d{1,2}) to (May \d{1,2}, 20\d{2})", main_text)
    who = re.search(r"The JJ/WBGSP is open to citizens of certain developing countries with relevant professional experience[^.]*\.", main_text)
    year = (w1 or w2).group(2)[-4:] if (w1 or w2) else None
    deadlines = [d for d in [{"date": parse_date(w1.group(2)), "label": "Application Window 1"} if w1 else None,
                             {"date": parse_date(w2.group(2)), "label": "Application Window 2"} if w2 else None] if d and d["date"]]
    opens = parse_date(f"{w1.group(1)}, {year}") if w1 and year else None
    country_html = f.get(COUNTRIES)
    clines = body_lines(country_html)
    start = next((i for i, x in enumerate(clines) if x == "lp-body-content"), -1) + 1
    names = []
    for x in clines[start:]:
        if x in ("»", "Scholarships Website") or x.startswith("col-"):
            break
        names.append(x)
    codes = sorted({NAMES.get(n) or iso(n) for n in names if NAMES.get(n) or iso(n)})
    missed = [n for n in names if not (NAMES.get(n) or iso(n))]
    list_html = f.get(PROGRAMS)
    items = programmes(body_lines(list_html))
    shared = f"{main_text}\n{html_text(country_html) or ''}\n{html_text(list_html) or ''}"
    records, rejected = [], []
    for uni, unit, prog in items:
        inst = f"{uni}, {unit}" if unit else uni
        host = host_of(uni)
        level = "phd" if re.search(r"\bph\.?d\b|doctor", prog, re.I) else "master"
        r = record(
            SOURCE, f"{uni}|{unit or ''}|{prog}",
            name=f"JJ/WBGSP scholarship: {prog} ({uni})", url=PROGRAMS, apply_url=MAIN, source_url=PROGRAMS,
            sponsor="World Bank and the Government of Japan", provider_type="multilateral", provider_country="US",
            institution=inst, host_countries=[host] if host else [], programmes=[prog], levels=[level], fields=fields_in(prog) or ["any"],
            nationalities=codes, domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
            full_funding=True if provides else None, covers=["tuition", "stipend", "travel", "insurance"] if provides else [],
            opens_on=opens, deadlines=deadlines, eligibility=who.group(0) if who else None, language="en",
            description="Only for applicants admitted to this participating programme; apply in the window that fits its academic calendar.",
            details={k: v for k, v in {"university": uni, "school": unit, "provides_text": provides.group(0) if provides else None,
                                       "windows": [w.group(0) for w in (w1, w2) if w], "eligible_countries": names,
                                       "host_country_from": "the university's location" if host else None}.items() if v},
            evidence={k: v for k, v in {"name": prog, "institution": uni, "provides": provides.group(0) if provides else None,
                                        "window_1": w1.group(0) if w1 else None, "window_2": w2.group(0) if w2 else None}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, shared)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"programmes {len(items)}, kept {len(records)}, rejected {len(rejected)}, countries {len(codes)} (unmatched {missed}), fetched {f.fetched}")


if __name__ == "__main__":
    main()

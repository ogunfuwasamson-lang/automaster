"""Türkiye Scholarships (Türkiye Bursları, the Turkish government's scholarships for international students, run by
YTB): one record per programme on its own programme pages. Full-time scholarships (associate, bachelor's, master's and
PhD) share one yearly application window and what they cover; the short-term ones (success, research, KATİP) have
their own terms. Monthly stipends are quoted in Turkish lira as the pages give them. robots.txt is empty (allows all).
Usage: python3 -I src_turkiye.py
"""
import os
import re
import sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TODAY, Blocked, Fetcher, HTTPError, check, html_text, parse_date, record, write

SOURCE = "turkiye"
BASE = "https://www.turkiyeburslari.gov.tr"
FULL = f"{BASE}/fulltimeprograms"
SHORT = f"{BASE}/shorttermprograms"
META = {"name": "Türkiye Scholarships (Türkiye Bursları)", "url": FULL, "publisher": "Presidency for Turks Abroad and Related Communities (YTB), Republic of Türkiye",
        "source_type": "government", "country": "TR", "terms": "robots.txt is empty (allows all); the programme pages"}
APPLY = "https://tbbs.turkiyeburslari.gov.tr"


def lira(s):
    return int(s.replace(".", "")) if s else None


def window(text):
    """the yearly application window ("between 10 January and 20 February ... every year"): the next one from today."""
    m = re.search(r"between (\d{1,2} January) and (\d{1,2} February)", text)
    if not m:
        return None, None, None
    year = TODAY.year if TODAY <= date(TODAY.year, 2, 20) else TODAY.year + 1
    return parse_date(f"{m.group(1)} {year}"), parse_date(f"{m.group(2)} {year}"), m.group(0)


def main():
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    try:
        full, short = html_text(f.get(FULL)) or "", html_text(f.get(SHORT)) or ""
    except (HTTPError, Blocked) as e:
        write(SOURCE, META, [], [{"source_ref": "pages", "name": None, "problems": [str(e)]}])
        return
    covers_m = re.search(r"Scope of the Scholarship University and Department Placement Monthly Stipend Undergraduate : ([\d.]+) TL, Master’s: ([\d.]+) TL, PhD: ([\d.]+) TL "
                         r"Tuition Fee Turkish Language Course \(1 Year\) Accommodation Health Insurance Once-off Flight Ticket", full)
    opens, closes, window_text = window(full)
    ug, ms, phd = (lira(covers_m.group(i)) for i in (1, 2, 3)) if covers_m else (None, None, None)
    covers = ["tuition", "stipend", "housing", "insurance", "travel", "language_course"] if covers_m else []
    common = dict(sponsor="Republic of Türkiye (YTB)", provider_type="government", provider_country="TR", host_countries=["TR"], fields=["any"],
                  nationalities_excluded=["TR"], domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
                  apply_url=APPLY, currency="TRY", amount_period="per_month", language="en", review_state="auto_verified")
    programmes = [
        ("associate", "Associate Degree Scholarship Program", ["vocational"], ug, r"Associate Degree Scholarship Programs"),
        ("bachelor", "Bachelor’s Scholarship Program", ["bachelor"], ug, r"Bachelor’s Scholarship Program"),
        ("graduate", "Graduate Scholarship Program", ["master", "phd"], None, r"Graduate Scholarship Program"),
    ]
    for ref, name, levels, monthly, quote in programmes:
        if not re.search(quote, full):
            rejected.append({"source_ref": ref, "name": name, "problems": ["programme not on the page"]})
            continue
        r = record(
            SOURCE, ref, name=f"Türkiye Scholarships: {name}", url=FULL, source_url=FULL, levels=levels,
            full_funding=bool(covers_m), covers=covers, opens_on=opens, deadline=closes,
            amount_min=monthly if monthly else (ms if ref == "graduate" else None), amount_max=monthly if monthly else (phd if ref == "graduate" else None),
            amount_note=(f"{monthly:,} TL a month" if monthly else (f"{ms:,} TL a month (master's), {phd:,} TL (PhD)" if ms and phd else None)),
            description="Full scholarship: university placement, monthly stipend, tuition, a year of Turkish, accommodation, health insurance and flights. "
                        "Applications through the Türkiye Scholarships Application System (TBBS).",
            details={k: v for k, v in {"window": window_text, "stipends_text": covers_m.group(0) if covers_m else None}.items() if v},
            evidence={k: v for k, v in {"name": name, "covers": covers_m.group(0) if covers_m else None, "window": window_text}.items() if v},
            **common,
        )
        bad = check(r, full)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)

    success = re.search(r"Success Scholarship Program \(1 year\).{0,600}?Undergraduate: ([\d.]+) TL Master’s: ([\d.]+) TL PhD: ([\d.]+) TL", short)
    research = re.search(r"Research Scholarship Program \(3-12 months\).{0,700}?Monthly Stipend: ([\d.]+) TL", short)
    katip = re.search(r"KATİP \(8 months\).{0,500}?Monthly Stipend: ([\d.]+) TL", short)
    for ref, m, name, levels, lo, hi, desc, extra in [
        ("success", success, "Success Scholarship Program", ["bachelor", "master", "phd"], lira(success.group(1)) if success else None, lira(success.group(3)) if success else None,
         "For students already studying at Turkish universities on their own, with outstanding results: a monthly stipend for one academic year (no accommodation or other costs).",
         {"for": "international students already enrolled at a Turkish university", "covers_only": "monthly stipend"}),
        ("research", research, "Research Scholarship Program", ["phd", "postdoc"], lira(research.group(1)) if research else None, lira(research.group(1)) if research else None,
         "For international researchers and academics (PhD holders, or PhD candidates at the dissertation stage) to work with Turkish academics for 3 to 12 months; open all year, assessed four times a year.",
         {"rolling": True, "covers_only": "monthly stipend"}),
        ("katip", katip, "KATİP: Turkish Communication Program for Public Officials and Academics", [], lira(katip.group(1)) if katip else None, lira(katip.group(1)) if katip else None,
         "Eight months of Turkish for foreign public officials, diplomats, academics and researchers, with a stipend, accommodation and return flights.",
         {"for": "foreign public officials, diplomats, academics and researchers"}),
    ]:
        if not m:
            rejected.append({"source_ref": ref, "name": name, "problems": ["programme or its stipend not on the page"]})
            continue
        r = record(
            SOURCE, ref, name=f"Türkiye Scholarships: {name}", url=SHORT, source_url=SHORT, levels=levels,
            amount_min=lo, amount_max=hi, amount_note=f"{lo:,} to {hi:,} TL a month" if lo != hi else f"{lo:,} TL a month",
            rolling=ref == "research", description=desc, details=extra,
            evidence={"name": name.split(": ", 1)[-1], "stipend": m.group(0)[-60:]},
            **common,
        )
        bad = check(r, short)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Swiss Government Excellence Scholarships (SERI / the Federal Commission for Scholarships for Foreign Students): one
record per country of origin and scholarship type (research fellowship, PhD, arts), from SERI's own A-Z list of
countries (a PDF on sbfi.admin.ch: opening date, submission deadline, the types on offer, the Swiss embassy that takes
applications). The monthly amount and age limit are quoted from SERI's scholarship page. robots.txt disallows nothing.
Usage: python3 -I src_swissexcellence.py      (needs pdftotext)
"""
import os
import re
import subprocess
import sys
import tempfile
from datetime import date

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Fetcher, check, clean, html_text, iso, record, write)

SOURCE = "swissexcellence"
PAGE = "https://www.sbfi.admin.ch/en/swiss-government-excellence-scholarships"
GLANCE = "https://www.sbfi.admin.ch/en/swiss-government-excellence-scholarships-at-a-glance"
META = {"name": "Swiss Government Excellence Scholarships, by country", "url": PAGE, "publisher": "State Secretariat for Education, Research and Innovation (SERI)",
        "source_type": "pdf", "country": "CH", "terms": "robots.txt: Disallow (nothing); SERI's own published country list",
        "refresh": "collector"}  # read from PDFs, which the funding agent can't: refreshed by running this again
MON = {"jan": 1, "feb": 2, "mär": 3, "mar": 3, "mrz": 3, "apr": 4, "mai": 5, "may": 5, "jun": 6, "jul": 7, "aug": 8, "sep": 9, "okt": 10, "oct": 10,
       "nov": 11, "dez": 12, "dec": 12}
DATE = re.compile(r"(\d{1,2})\.\s?([A-Za-zä]{3})\.?\s(\d{2})\b")
TYPES = {"Research Fellowship": ("research_grant", ["master", "phd"]), "PhD": ("scholarship", ["phd"]), "Arts": ("scholarship", ["master"]),
         "Master": ("scholarship", ["master"])}


def dmy(m):
    mo = MON.get(m.group(2).lower())
    try:
        return date(2000 + int(m.group(3)), mo, int(m.group(1))).isoformat() if mo else None
    except ValueError:
        return None


def pdf_text(f, url):
    raw = f.get(url, binary=True)
    with tempfile.NamedTemporaryFile(suffix=".pdf") as t:
        t.write(raw)
        t.flush()
        return subprocess.run(["pdftotext", "-layout", t.name, "-"], capture_output=True, text=True, check=True).stdout


def blocks(text):
    """one row per country, anchored on the line that carries its dates (or "n.a." when there's no offer); the lines
    halfway to the next anchor belong to it (its types, contacts and address sit above and below that line)."""
    header = re.compile(r"^(Submission|Opening of the|deadline,|Scholarship types|call for online|11:59 PM|available|application \(Swiss local|time\)|Country\b)")
    lines = ["" if header.match(ln.strip()) else ln for ln in text.splitlines()]  # the column headings each page repeats
    anchors = []
    for i, ln in enumerate(lines):
        ds = list(DATE.finditer(ln))
        if len(ds) >= 2:
            anchors.append((i, ds[0].start(), ds))
        elif re.search(r"\sn\.a\.(\s|$)", ln) and clean(ln[:25]):
            anchors.append((i, ln.index("n.a.") - 20 if ln.index("n.a.") > 20 else 25, None))
    rows = []
    for k, (i, col, ds) in enumerate(anchors):
        lo = (anchors[k - 1][0] + i) // 2 + 1 if k else max(0, i - 6)
        hi = (i + anchors[k + 1][0]) // 2 if k + 1 < len(anchors) else min(len(lines) - 1, i + 6)
        b = lines[lo:hi + 1]
        # the name: the text before the dates, plus the line above or below when a long name wraps ("Congo, Republic" /
        # "(Brazzaville)"); only text that starts in the first column counts, so types and contacts never join it
        parts = []
        for j in (i - 1, i, i + 1):
            seg = lines[j][:col] if 0 <= j < len(lines) else ""
            if seg.strip() and len(seg) - len(seg.lstrip()) <= 2 and not re.search(r"\d|@|No scholarship|offer available", seg):
                parts.append(clean(seg))
        on_line = clean(lines[i][:col]) if not re.search(r"\d|@", lines[i][:col]) else None
        name = clean(" ".join(parts)) or on_line
        if ds is None:
            rows.append({"country": name, "none": True})
            continue
        rows.append({"country": name, "name_on_line": on_line or (parts[0] if parts else name), "opens": dmy(ds[0]), "closes": dmy(ds[1]),
                     "opens_text": ds[0].group(0), "closes_text": ds[1].group(0),
                     "types": [t for t in TYPES if any(re.search(rf"(^|\s){re.escape(t)}(\s|$)", ln) for ln in b)],
                     "emails": sorted({e for ln in b for e in EMAIL.findall(ln)}),
                     "phones": sorted({clean(p) for ln in b for p in re.findall(r"\b00[\d ]{7,}\d(?:/\d+)?", ln)}),
                     "office": clean(", ".join(x for x in (clean(re.sub(r"\b00[\d ]{6,}\d(?:[-/]\d+)?", " ", ln[125:])) for ln in b if len(ln) > 125)
                                                if x and not EMAIL.search(x))),
                     "text": " ".join(b)})
    return rows


def main():
    f = Fetcher(delay=1.5)
    page = html_text(f.get(PAGE)) or ""
    glance_html = f.get(GLANCE)
    pdf = next((a["href"] for a in BeautifulSoup(glance_html, "lxml").select("a[href]") if "A_Z_List" in a["href"]), None)
    if not pdf:
        sys.exit("no A-Z list linked from the at-a-glance page")
    pdf = pdf if pdf.startswith("http") else "https://www.sbfi.admin.ch" + pdf
    text = pdf_text(f, pdf)
    funding = re.search(r"\(max\. age: (\d+) / funding: CHF ([\d']+)\.--/month\)", page)
    records, rejected, no_offer = [], [], 0
    for row in blocks(text):
        if row.get("none"):
            no_offer += 1
            continue
        code = iso(row["country"]) or ("PS" if re.search(r"palestin|west bank|gaza", row["country"], re.I) else None)
        for t in row["types"]:
            category, levels = TYPES[t]
            research = t in ("Research Fellowship", "PhD")
            r = record(
                SOURCE, f"{(code or row['country']).lower()}/{t.lower().replace(' ', '-')}",
                name=f"Swiss Government Excellence Scholarship ({t}): {row['country']}",
                url=PAGE,
                source_url=pdf,
                sponsor="Swiss Confederation (Federal Commission for Scholarships for Foreign Students, SERI)",
                provider_type="government",
                provider_country="CH",
                host_countries=["CH"],
                levels=levels,
                fields=["any"] if research else ["arts_humanities"],
                nationalities=[code] if code else [],
                domestic_only=False,
                intl_eligible=True,
                category=category,
                amount_min=float(funding.group(2).replace("'", "")) if (funding and research) else None,
                amount_max=float(funding.group(2).replace("'", "")) if (funding and research) else None,
                currency="CHF" if (funding and research) else None,
                amount_period="per_month" if (funding and research) else None,
                opens_on=row["opens"],
                deadline=row["closes"],
                deadlines=[{"date": row["closes"], "label": f"Submission deadline {row['closes_text']}, 11:59 PM Swiss time"}] if row["closes"] else [],
                application_mode="via_university" if False else "direct",
                requirements={"age_max": int(funding.group(1))} if (funding and research) else {},
                description=f"A Swiss Government Excellence Scholarship ({t}) for applicants from {row['country']}, to do research or study in Switzerland. "
                            "Applications go to the Swiss representation named below, by the deadline in SERI's country list.",
                contact_emails=row["emails"],
                contact_phone=row["phones"][0] if row["phones"] else None,
                language="en",
                details={"office": row["office"] or None, "types_offered_in_country": row["types"], "country_list": pdf,
                         "opens_text": row["opens_text"], "closes_text": row["closes_text"]},
                evidence={k: v for k, v in {"name": row["name_on_line"], "deadline": row["closes_text"], "opens": row["opens_text"],
                                            "amount": funding.group(0) if (funding and research) else None}.items() if v},
                review_state="auto_verified" if code else "needs_review",
            )
            bad = check(r, f"{row['text']}\n{page}")
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"countries without an offer: {no_offer}; fetched {f.fetched}")


if __name__ == "__main__":
    main()

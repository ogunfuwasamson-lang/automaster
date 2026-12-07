"""Scholarships for international students in Japan from local governments, international exchange associations and
private foundations, from the official pamphlet "Scholarship for International Students in Japan" (JASSO / Study in
Japan, studyinjapan.go.jp): each row of its tables (foundation and scholarship, contacts, who qualifies, age limit,
designated countries, schools and fields, the amount, duration, application period, grantees). robots.txt allows it.
Usage: python3 -I src_jasso.py      (needs pdfplumber)
"""
import os
import re
import sys
import tempfile

import pdfplumber

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COUNTRIES, EMAIL, Fetcher, check, clean, fields_in, norm_for_match, record, write)

SOURCE = "jasso"
PDF = "https://www.studyinjapan.go.jp/en/assets/pdf/scholarship_pamphlet_en.pdf"
META = {"name": "Scholarship for International Students in Japan (JASSO pamphlet)", "url": "https://www.studyinjapan.go.jp/en/planning/scholarships/other-scholarships/",
        "publisher": "Japan Student Services Organization (JASSO)", "source_type": "pdf", "country": "JP",
        "terms": "studyinjapan.go.jp robots.txt allows it; JASSO's own published pamphlet",
        "refresh": "collector"}  # read from a PDF, which the funding agent can't: refreshed by running this again
QUAL = {"U": "bachelor", "M": "master", "D": "phd", "R": "phd", "JC": "vocational", "ST": "vocational", "CT": "vocational", "JL": "language", "UJ": "bachelor",
        "P": "phd", "A": "bachelor"}


def countries_named(text):
    t = " " + norm_for_match(text) + " "
    return sorted({code for code, c in COUNTRIES.items() if code != "JP" and any(len(norm_for_match(n)) > 3 and f" {norm_for_match(n)} " in t for n in c["names"])})


def rows(path):
    """the scholarship rows of the pamphlet's tables, with a continuation row (no number) merged into the one above."""
    out, texts, section_no = [], [], [1]
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            texts.append(page.extract_text() or "")
            for t in page.extract_tables():
                for row in t:
                    cells = [clean((c or "").replace("\n", " ")) or "" for c in row]
                    raw = [(c or "") for c in row]
                    if len(cells) < 15:
                        continue
                    if re.fullmatch(r"\d{1,3}", cells[0] or ""):
                        if out and int(cells[0]) < int(out[-1]["cells"][0]):  # numbering restarts in each section of the pamphlet
                            section_no[0] += 1
                        out.append({"cells": cells, "raw": raw, "section": section_no[0]})
                    elif out and not any(cells[:3]) and any(cells[13:16]):
                        prev = out[-1]["cells"]
                        for i in range(13, min(len(cells), len(prev))):
                            if cells[i]:
                                prev[i] = f"{prev[i]} / {cells[i]}"
    return out, "\n".join(texts)


def amount(text):
    """'200/Y' (¥1,000 units) -> (200000, 'per_year'); '20/M' -> (20000, 'per_month')."""
    m = re.search(r"(\d[\d,.]*)\s*/\s*([YMS])\b", text or "")
    if not m:
        return None, None
    n = float(m.group(1).replace(",", "")) * 1000
    return n, {"Y": "per_year", "M": "per_month", "S": "per_semester"}[m.group(2)]


def main():
    f = Fetcher(delay=1.5)
    raw = f.get(PDF, binary=True)
    with tempfile.NamedTemporaryFile(suffix=".pdf") as t:
        t.write(raw)
        t.flush()
        found, text = rows(t.name)
    records, rejected = [], []
    for row in found:
        c = row["cells"]
        name_lines = [clean(x) for x in (row["raw"][1] or "").split("\n") if clean(x)]
        english = [x for x in name_lines if re.search(r"[A-Za-z]", x) and not re.search(r"[぀-ヿ一-鿿]", x)]
        sponsor = english[0] if english else (name_lines[0] if name_lines else None)
        scholarship = " ".join(english[1:]) if len(english) > 1 else sponsor
        contact = row["raw"][2] or ""
        site = next((m.group(0) for line in contact.split("\n") for m in [re.search(r"https?://\S+|www\.\S+", line)] if m and "@" not in m.group(0)), None)
        url = (site if site.startswith("http") else "https://" + site).rstrip(".,;") if site else META["url"]
        quals = sorted({QUAL[q] for q in re.findall(r"\b(UJ|JC|ST|CT|JL|U|M|D|R|P)\b", c[5] or "") if q in QUAL})
        age = re.search(r"\b(\d{2})\b", c[6] or "")
        nats = countries_named(c[7]) if c[7] not in ("", "−", "-") else []
        amt, period = amount(c[13])
        dur = re.search(r"(\d+)\s*y", c[14] or "") or None
        months = int(dur.group(1)) * 12 if dur else (int(re.search(r"(\d+)\s*m", c[14]).group(1)) if re.search(r"(\d+)\s*m", c[14] or "") else None)
        grantees = re.match(r"^\s*(\d{1,4})\b", c[17] or "") if len(c) > 17 else None
        token = re.search(r"\d[\d,.]*\s*/\s*[YMS]\b", c[13] or "")
        r = record(
            SOURCE, f"{row['section']}-{c[0]}",
            name=scholarship or sponsor,
            url=url, source_url=PDF,
            sponsor=sponsor,
            provider_type="government" if re.search(r"\b(city|pref\.?|prefecture|prefectural|town|municipal)\b", sponsor or "", re.I) else "foundation",
            provider_country="JP", host_countries=["JP"],
            levels=quals, fields=fields_in(c[9]) if c[9] not in ("", "−") else ["any"],
            nationalities=nats, domestic_only=False, intl_eligible=True,
            category="scholarship",
            amount_min=amt, amount_max=amt, currency="JPY" if amt else None, amount_period=period, amount_note=c[13] or None,
            duration_months=months, awards_count=int(grantees.group(1)) if grantees else None,
            application_mode="via_university" if (c[4] or "").strip().startswith("S") else "direct",
            requirements={k: v for k, v in {"age_max": int(age.group(1)) if age and 16 <= int(age.group(1)) <= 70 else None,
                                            "non_student_visa_ok": (c[11] or "").strip().upper().startswith("Y") or None}.items() if v},
            description=f"A scholarship for international students in Japan from {sponsor}."
                        f"{' Designated schools: ' + c[8] + '.' if c[8] not in ('', '−') else ''}{' Countries: ' + c[7] + '.' if c[7] not in ('', '−') else ''}",
            eligibility=c[12] if c[12] not in ("", "−") else None,
            contact_emails=sorted(set(EMAIL.findall(contact.replace("\n", ""))))[:3], language="en",
            details={"qualifier_codes": c[5], "designated_countries": c[7] or None, "designated_schools": c[8] or None, "designated_fields": c[9] or None,
                     "plural_grants": c[10] or None, "duration_text": c[14] or None, "application_period": c[15] or None, "selection": c[16] or None,
                     "inquiry": "school" if (c[3] or "").startswith("S") else "foundation", "pamphlet_no": f"{row['section']}-{c[0]}"},
            evidence={k: v for k, v in {"name": english[1] if len(english) > 1 else sponsor, "amount": token.group(0) if token else None}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

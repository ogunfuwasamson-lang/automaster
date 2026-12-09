"""McGill University's Undergraduate Scholarships and Awards calendar (www.mcgill.ca/studentawards): the yearly PDF that
lists every undergraduate award with its terms and value, linked from the calendar's page (the link changes with each
revision, so it is read from the page every run). Each award becomes one record: its name, terms, value, and which part
of the calendar it's in (entrance awards for students entering McGill, awards for current students by faculty,
financial assistance, activity, athletic and external awards). Entrance scholarships have no individual applications:
students are considered through McGill's entrance scholarship application. robots.txt asks for 5 seconds between
requests and disallows nothing on these pages.
Usage: python3 -I src_mcgill.py      (needs pdftotext)
"""
import os
import re
import subprocess
import sys
import tempfile
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Fetcher, audience, norm_for_match, category_of, check, clean, fields_in, money_line, record, slugify, write

SOURCE = "mcgill"
BASE = "https://www.mcgill.ca"
CALENDAR = f"{BASE}/studentawards/undergraduate-scholarships-and-awards"
ENTRANCE = f"{BASE}/studentaid/scholarships-aid/future-undergrads/entrance-scholarships"
META = {"name": "McGill University's Undergraduate Scholarships and Awards calendar", "url": CALENDAR, "publisher": "McGill University",
        "source_type": "university", "country": "CA",
        "terms": "robots.txt asks for 5 seconds between requests (Crawl-delay: 5) and disallows nothing on these pages"}
TOP = {"2": "entrance", "3": "in_course", "4": "financial_assistance", "5": "activity", "6": "athletic", "7": "external"}
TOP_TITLES = re.compile(r"^([2-7])\.\s+(Entrance Scholarships and Awards|Awards to McGill Students In-Course|Financial Assistance|Activity Awards|"
                        r"Athletic Awards|External Awards)\s*$")
SUB = re.compile(r"^([2-7])\.(\d+)\.\s+(.+?)\s*$")
NOISE = re.compile(r"^\s*(UNDERGRADUATE SCHOLARSHIPS AND AWARDS|Disclaimer:|McGill University reserves the right to make changes.*|"
                   r"values, and revising or cancelling particular awards.*|McGill University, Undergraduate Scholarships and Awards 20\d\d-20\d\d\s+\d+|"
                   r"\d+\s+20\d\d-20\d\d Undergraduate Scholarships and Awards, McGill University)\s*$")
VALUE = re.compile(r"((?:(?:Estimated|Minimum|Maximum)\s+)?(?:Award\s+)?Value\s*:\s*.+)")
HEADING = re.compile(r"^(Medals?|Prizes?|General Regulations.*|Scholarships|Bursaries|Awards|Loans?|Plaques?)$")
ACRONYMS = {"STEM", "IBM", "CIBC", "BMO", "RBC", "TD", "KPMG", "PWC", "CN", "CP", "SNC", "CAE", "BCE", "NSERC", "MBA", "BCL", "JD", "MD", "PHD",
            "IEEE", "CPA", "US", "USA", "UK", "UN", "HEC", "MUHC", "RVH", "MNI", "IODE", "YMCA", "YWCA", "LLB", "LLD", "BSC", "BA", "BCOM", "BENG",
            "MSC", "II", "III", "IV", "AEFSS", "SUS", "AUS", "EUS", "MUS", "SSMU", "CEGEP", "QC", "ON", "BC", "AB", "NB", "NS", "PEI", "NL", "MWAA",
            "HSBC", "CGI", "CAA", "AIME", "ASCE", "CSCE", "CSME", "ACI", "AMAC", "FPInnovations"}
SMALL = {"and", "of", "in", "the", "for", "to", "at", "on", "by", "with", "a", "an", "de", "du", "des", "la", "le", "et"}
RESTRICTED = re.compile(r"\b(?:sons?|daughters?|children|dependants?|dependents?|descendants?|relatives|employees|members) of (?:an? |the )?[^.;\n]{3,140}", re.I)
WHO_ONLY = re.compile(r"(?:who are|who qualify to be|must be|open (?:only )?to|restricted to|limited to|available (?:only )?to|awarded to|given to)\s+(?:the\s+)?$", re.I)


def pdf_text(f, url):
    raw = f.get(url, binary=True)
    with tempfile.TemporaryDirectory() as d:  # a downloaded file, in a directory of its own
        path = os.path.join(d, "calendar.pdf")
        with open(path, "wb") as fh:
            fh.write(raw)
        return subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True, check=True).stdout


def title_case(s):
    out = []
    for i, w in enumerate(s.split()):
        core = re.sub(r"[^A-Za-z]", "", w)
        if core.upper() in ACRONYMS or re.fullmatch(r"(?:[A-Z]\.){2,}[A-Z]?\.?", w):  # STEM, B.SC.
            out.append(w)
        elif i and w.lower() in SMALL:
            out.append(w.lower())
        else:
            t = w.capitalize()
            t = re.sub(r"(?<=\b[Mm]c)([a-z])", lambda m: m.group(1).upper(), t)  # McGill, McConnell
            t = re.sub(r"(?<=['’-])([a-z])(?=[a-z])", lambda m: m.group(1).upper(), t)  # O'Brien, Smith-Jones (not Men's)
            t = re.sub(r"(?<=\()([a-z])(?=[a-z])", lambda m: m.group(1).upper(), t)  # (Montreal), not Award(s)
            out.append(t)
    return " ".join(out)


def is_title(line):
    s = line.strip()
    letters = re.sub(r"[^A-Za-z]", "", s)
    return (len(letters) >= 6 and len(s) <= 150 and sum(c.isupper() for c in letters) / len(letters) > 0.9 and not s.endswith(".")
            and len(s.split()) >= 2 and not re.match(r"^(THERE ARE|THE FIRST AWARD|NOTE)\b", s))


def awards(text):
    """(section, subsection title, award title as printed, its terms) for each award in the calendar's body."""
    lines = [l.rstrip() for l in text.split("\n") if not NOISE.match(l)]
    start = next(i for i, l in enumerate(lines) if TOP_TITLES.match(l.strip()) and l.strip().startswith("2."))
    lines = [l for l in lines[start:] if l.strip()]
    section, sub, out, cur = None, None, [], None
    i = 0
    while i < len(lines):
        s = lines[i].strip()
        top = TOP_TITLES.match(s)
        sm = SUB.match(s)
        if top:
            section, sub, cur = TOP[top.group(1)], None, None
        elif sm and not re.match(r"^\d+\.\s", s) and len(s) < 100:
            sub, cur = sm.group(3), None
        elif is_title(s) and i + 1 < len(lines):
            # a title (one or two lines) runs straight into its terms, which are in mixed case
            two = is_title(lines[i + 1].strip()) and i + 2 < len(lines) and not is_title(lines[i + 2].strip())
            nxt = lines[i + 2 if two else i + 1].strip()
            if re.search(r"[a-z]", nxt):
                name = s + (" " + lines[i + 1].strip() if two else "")
                cur = {"section": section, "sub": sub, "title": name, "terms": []}
                out.append(cur)
                i += 2 if two else 1
                continue
            cur = None
        elif cur is not None:
            cur["terms"].append(s)
        i += 1
    return out


def own_terms(a):
    """the award's lines without headings that follow it on the page, and its value line apart."""
    lines = [l for l in a["terms"] if not HEADING.match(l)]
    at = next((i for i, l in enumerate(lines) if VALUE.search(l)), None)
    value = VALUE.search(lines[at]) if at is not None else None
    about = clean(" ".join(lines[:at] + ([lines[at][:value.start()]] if value and value.start() else []) + lines[at + 1:] if at is not None else lines)) or ""
    return about, value


def is_award(a, about):
    """not a cross-reference ("See Faculty of ...") or a name listed with no terms (the calendar's list of old restricted funds)."""
    plain = lambda s: re.sub(r"[^a-z]", "", (s or "").lower())
    return bool(about) and not about.startswith("See ") and not plain(a["title"]).startswith(plain(about)[:max(8, len(plain(about)) - 2)])


def build(a, pdf_url, ref, about, value):
    line, lo, hi, cur = money_line(value.group(1), "CAD", dollar="CAD") if value else (None, None, None, None)
    name = title_case(a["title"])
    entrance = a["section"] == "entrance"
    domestic, intl = audience(about, "CA")
    restricted = [m.group(0) for m in RESTRICTED.finditer(about) if WHO_ONLY.search(about[max(0, m.start() - 60):m.start()])]
    who = ("students entering McGill for the first time (considered through McGill's entrance scholarship application; "
           "no application for individual awards)") if entrance else (
        "current McGill students (most awards need no application unless the terms say so)" if a["section"] != "external" else None)
    return record(
        SOURCE, ref, name=name, url=CALENDAR, apply_url=ENTRANCE if entrance else CALENDAR, source_url=pdf_url,
        sponsor="McGill University", provider_type="university", institution="McGill University", provider_country="CA", host_countries=["CA"],
        levels=["bachelor"], fields=fields_in(f"{name} {about}") or ["any"], domestic_only=domestic, intl_eligible=intl,
        category=category_of(name, default="bursary" if a["section"] == "financial_assistance" else "scholarship"), application_mode="via_university",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value.group(1) if value else None,
        eligibility=about[:2000] or None, description=about[:600] or None, language="en",
        details={k: v for k, v in {"stage": a["section"], "faculty": a["sub"], "audience": who,
                                   "renewable": True if value and re.search(r"\brenewable\b", value.group(1), re.I) and not re.search(r"non-?renewable", value.group(1), re.I) else None,
                                   "restricted_to": restricted[0][:300] if restricted else None}.items() if v},
        evidence={k: v for k, v in {"name": a["title"], "amount": value.group(1) if value and (lo or hi) else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=5.0)
    page = BeautifulSoup(f.get(CALENDAR), "lxml")
    link = next((a["href"] for a in (page.select_one("main") or page).select("a[href]") if a["href"].lower().endswith(".pdf")), None)
    if not link:
        raise SystemExit("the calendar's page links no PDF")
    pdf_url = urllib.parse.urljoin(CALENDAR, link)
    text = pdf_text(f, pdf_url)
    records, rejected, refs = [], [], {}
    flat = norm_for_match(text).replace(" ", "")  # what check() compares quotes against, worked out once for the whole calendar
    skipped = 0
    for a in awards(text):
        about, value = own_terms(a)
        if not is_award(a, about):
            skipped += 1
            continue
        ref = "/" + slugify(title_case(a["title"]), 90)
        if ref in refs:  # the same name in two faculties
            ref += "-" + slugify(a["sub"] or a["section"], 40)
        n = 2
        while ref in refs:
            ref, n = f"{ref.rsplit('~', 1)[0]}~{n}", n + 1
        refs[ref] = True
        r = build(a, pdf_url, ref, about, value)
        bad = check(r) + [f"evidence {k}" for k, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat]
        (rejected if bad else records).append({"source_ref": ref, "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"awards {len(records) + len(rejected)}, kept {len(records)}, rejected {len(rejected)}, cross-references and bare names skipped {skipped}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

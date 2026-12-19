"""LUISS Guido Carli's calls ("bandi") for students (www.luiss.it/en/university/bandi/<call>): every page under that path
in the site's sitemap. The path holds calls of every kind: teaching contracts, professorships, research contracts and
fellowships, visiting professors, tenders and market surveys (all rejected, with the reason) and the calls students apply
for (scholarships and fee waivers by admission route, degree prizes for theses, a fee exemption for one region's students,
part-time work for enrolled students), which are kept. A page is read from its title, the "Date" range under it (opening
and closing day of the call) and its text; the call's own document is a PDF and is not read. robots.txt has no rule for
these pages and sets no crawl-delay.
Usage: python3 -I src_luiss.py [max_pages]
"""
import os
import re
import sys
from datetime import timedelta

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, group_limit, intl_in, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, sections, without_thresholds, write)

SOURCE = "luiss"
BASE = "https://www.luiss.it"
ROOT = f"{BASE}/en/university/bandi/"
INSTITUTION = "LUISS Guido Carli"
META = {"name": "LUISS Guido Carli's calls for students (bandi)", "url": ROOT, "publisher": INSTITUTION, "source_type": "university", "country": "IT",
        "terms": "robots.txt has no rule for these pages; every page under /en/university/bandi/ in the sitemap, the student calls kept and the "
                 "staff, research, tender and procurement calls rejected"}
PAGE = re.compile(r"^" + re.escape(ROOT) + r"[^/?#]+/?$")
STAFF = re.compile(r"\b(professors?|post-?doctoral|postdoc\w*|research (contract|fellowship|grant|position|assignment|project)|collaboration contract|"
                   r"tenure[- ]track|vacancy|contract teaching|teaching (contracts?|positions?)|lists? of (qualified|eligible) candidates|"
                   r"comparative (assessment|selection)|competitive assessment|expressions? of interest|MUR-funded project|\d\d/[A-Z]{2,5}-\d\d)\b", re.I)
TENDER = re.compile(r"\b(market survey|procurement|consultancy|tender|quotes?|supply|services? assignments?)\b", re.I)
STUDENT = re.compile(r"\b(scholarships?|prizes?|awards?|exemption|waivers?|part-time (jobs?|work)|bursar(y|ies)|grants?|mobility)\b", re.I)
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"
DATE = rf"(?:\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTH},?\s+20\d\d|{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+20\d\d)"
ITALIAN = {"gennaio": "January", "febbraio": "February", "marzo": "March", "aprile": "April", "maggio": "May", "giugno": "June", "luglio": "July",
           "agosto": "August", "settembre": "September", "ottobre": "October", "novembre": "November", "dicembre": "December"}
RANGE = re.compile(rf"\b(?:from|between)\s+{DATE}\s+(?:to|until|through|and)\s+[^.;]{{0,40}}?({DATE})", re.I)
CUE = re.compile(rf"\b(?:deadline|closing date|closes?|apply by|submitted\s+(?:by|before|until)|no later than|until|by|entro il|entro)\b[^.;]{{0,80}}?({DATE})", re.I)
LUISS_INTL = re.compile(r"\b(international students?|non-?EU|extra-?EU|citizenship other than Italian|excluding Italy)\b", re.I)
ITALIANS_ONLY = re.compile(r"\b(students?|candidates?|applicants?) (with|who hold|holding) Italian citizenship\b|\bItalian citizens\b", re.I)
FUNDING = re.compile(r"[€]\s?\d|\bscholarships?\b|\bprizes?\b|\bawards?\b|\bexemption\b|\bwaivers?\b|\bpart-time\b", re.I)


def english_months(text):
    return re.sub(r"\b(" + "|".join(ITALIAN) + r")\b", lambda m: ITALIAN[m.group(1).lower()], text, flags=re.I)


def read(html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    main = s.select_one("div.site-main") or s.body or s  # the page's header element wraps the whole page in the parsed tree
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    lines = []
    for head, text in sections(main, levels=("h2", "h3", "h4")):
        lines += [x for x in ([head] if head else []) + (text.split("\n") if text else []) if x]
    return name, lines


def block_dates(lines):
    """the call's "Date:" block: opening and closing day as written (dd/mm/yyyy)."""
    for i, x in enumerate(lines):
        if x.strip().lower() == "date:":
            found = re.findall(r"\d{1,2}/\d{1,2}/20\d\d", " ".join(lines[i + 1:i + 4]))
            return found
    return []


def not_a_student_call(name):
    if STAFF.search(name):
        return "not a student call (staff, teaching or research hiring)"
    if TENDER.search(name):
        return "not a student call (a tender or procurement notice)"
    if not STUDENT.search(name):
        return "not a student call (no scholarship, prize, waiver or student work in its title)"
    return None


def sentence_with(text, needle):
    for s in re.split(r"(?<=[.!?])\s+|\n+", text):
        if needle in s:
            return clean(s)
    return None


def convert(url, html):
    name, lines = read(html)
    page_text = "\n".join(lines)
    if not name:
        return None, page_text
    why = not_a_student_call(name)
    if why:
        return {"reject": why}, page_text
    body = [x for x in lines if x.strip() != name.strip() and x.strip().lower() != "date:" and not re.fullmatch(r"-?\s?\d{1,2}/\d{1,2}/20\d\d", x.strip())]
    body = [x for x in body if not re.match(r"^(call for applications?|read the|fill in|application form|apply|download|submit your|call for proposals|notice)\b", x, re.I)]
    text = english_months("\n".join(body))
    if not FUNDING.search(name + " " + text):
        return None, page_text
    ends = [m.group(1) for m in RANGE.finditer(text)]
    ends += [m.group(1) for m in CUE.finditer(text) if m.group(1) not in ends]
    dated = [(d, parse_date(d)) for d in ends]
    dates = [(d, p) for d, p in dated if p]
    if not dates:  # the page's own "Date:" range: its closing day
        shown = block_dates(lines)
        if len(shown) >= 2 and parse_date(shown[1]):
            dates = [(shown[1], parse_date(shown[1]))]
    dates = list(dict(((p, (d, p)) for d, p in dates)).values())
    deadlines = [{"date": p, "label": "Deadline"} for _, p in sorted(dates, key=lambda x: x[1])]
    # money: not the income limit a candidate's ISEE certificate must stay under
    money_text = "\n".join(x for x in without_thresholds(text).split("\n") if not re.search(r"\bISEE\b|\bincome\b", x, re.I) and re.search(r"€\s?\d|\d\s?euros?", x, re.I))
    line, lo, hi, cur = money_line(money_text, "EUR") if money_text else (None, None, None, None)
    amount_sentence = None
    if line:
        amount_sentence = next((clean(x) for x in re.split(r"(?<=[.!?])\s+", line) if re.search(r"€\s?\d|\d\s?euros?", x)), None)
    is_prize = bool(re.search(r"\b(prize|award)\b", name, re.I)) and not re.search(r"\bscholarships?\b|exemption|waiver", name, re.I)
    if re.search(r"exemption|waiver", name, re.I):
        category = "fee_waiver"
    elif re.search(r"part-time", name, re.I):
        category = "work_study"
    elif is_prize:
        category = "prize"
    else:
        category = category_of(name, default="") or "scholarship"
    period = (period_in(amount_sentence) or ("total" if re.search(r"\btotal(?:ing| amount)?\b", amount_sentence or "", re.I) else "one_off")) if (lo or hi) else None
    said, shut = intl_in(f"{name}. {text}", LUISS_INTL)
    italians = bool(ITALIANS_ONLY.search(f"{name}. {text}")) and not said
    dom, intl = (False, True) if (said and not shut) else ((True, False) if italians else (None, None))
    covers = ["tuition"] if re.search(r"\b(waivers?|exemptions?)\b", text, re.I) else []
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    first = dates[0] if dates else None
    first = min(dates, key=lambda x: x[1])[0] if dates else None
    evidence = {k: v for k, v in {"name": name, "amount": amount_sentence if (lo or hi) else None,
                                  "deadline": (sentence_with("\n".join(body), first) or first) if first else None}.items() if v}
    if first and first not in page_text and english_months(page_text).find(first) < 0:
        evidence.pop("deadline", None)
    levels = sorted(set(levels_in(f"{name} {' '.join(body[:3])}")) - {"language", "vocational", "school"})
    return record(
        SOURCE, url[len(ROOT):].rstrip("/"), name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="IT", institution=INSTITUTION, host_countries=["IT"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {' '.join(body[:2])}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=["IT"] if italians and dom else nationalities_in(f"{name}. {text}", "IT"), category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period,
        amount_note=(clean(line) or "")[:300] or None, deadlines=deadlines,
        application_mode="direct", requirements=requirements_in(text), description=clean(" ".join(body[:3]))[:700] or None,
        eligibility=None, contact_emails=emails, language="en",
        details={k: v for k, v in {"restricted_to": group_limit(name, text), "call_window": block_dates(lines) or None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
    robots = f.get(f"{BASE}/robots.txt", cache=False)
    queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots) or [f"{BASE}/sitemap.xml"]
    seen, urls = set(), set()
    while queue:
        sm = queue.pop(0).replace("&amp;", "&")
        if sm in seen:
            continue
        seen.add(sm)
        try:
            body = f.get(sm)
        except (HTTPError, Blocked):
            continue
        locs = [u.strip().replace("&amp;", "&") for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            urls |= {u for u in locs if PAGE.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected, names = [], [], set()
    old = (TODAY - timedelta(days=365)).isoformat()
    for url in urls[:limit] if limit else urls:
        ref = url[len(ROOT):].rstrip("/")
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a call for a student award (no funding in its text)"]})
            continue
        if "reject" in r:
            rejected.append({"source_ref": ref, "name": None, "problems": [r["reject"]]})
            continue
        if r.get("deadline") and r["deadline"] < old:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": ["an old call"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            continue  # the same call on two pages
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""The University of Victoria's award searches (webfilters.uvic.ca): undergraduate scholarships, graduate awards
(fgsawards) and bursaries. Each search page loads its rows from the address its own script calls (/api/<search>?start=
&end=); each row has the award's name and terms (linking to its page on uvic.ca), its dates (an application window,
"no application required", or two yearly deadlines), its value and number, and tags (department, application, renewable,
student focus, award type; for graduate awards the level). robots.txt allows everything.
Usage: python3 -I src_uvic.py
"""
import html as htmllib
import json
import os
import re
import sys
from datetime import date

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TODAY, Fetcher, audience, category_of, check, clean, fields_in, money_line, norm_for_match, record, write

SOURCE = "uvic"
BASE = "https://webfilters.uvic.ca"
SEARCHES = {"scholarships": ["bachelor"], "fgsawards": ["master", "phd"], "bursaries": ["bachelor"]}
META = {"name": "The University of Victoria's award searches", "url": f"{BASE}/scholarships", "publisher": "University of Victoria",
        "source_type": "university", "country": "CA", "terms": "robots.txt allows everything; the rows the search pages load from their own data address"}
MONTHS = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
                                      "November", "December"], 1)}
DAY = re.compile(r"\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\b")
FOCUS = {"Athletics": "student athletes", "Gender-based": "students of a particular gender (see the terms)", "Indigenous students": "Indigenous students",
         "Refugee/Protected Person": "refugees and protected persons", "Students with disabilities": "students with disabilities",
         "Visible minorities": "visible minority students"}


def next_day(month, day, after=None):
    """the next date with this month and day on or after today (or after a given date)."""
    floor = after or TODAY
    for y in (floor.year, floor.year + 1, floor.year + 2):
        try:
            d = date(y, MONTHS[month], int(day))
        except ValueError:
            return None
        if d >= floor:
            return d
    return None


def dates(text):
    """'February 15 - April 30' -> (opens, [deadline]); 'June 1 or October 15' -> (None, [both]); 'April 30' -> (None, [it])."""
    days = DAY.findall(text or "")
    if not days:
        return None, []
    if re.search(r"\d\s*[-–]\s*[A-Z]", text) and len(days) == 2:
        close = next_day(*days[1])
        opens = next_day(*days[0])
        if opens and close and opens > close:  # the window is open now
            opens = None
        return opens, [close] if close else []
    return None, sorted(d for d in (next_day(*x) for x in days) if d)


def tags(cell):
    return [htmllib.unescape(t) for t in (cell.get("tags") or [])] if isinstance(cell, dict) else []


def rows(search, payload):
    data = payload.get("data") or []
    if data and isinstance(data[0], dict) and "data" in data[0]:  # graduate awards come grouped by department
        for group in data:
            yield from group["data"]
    else:
        yield from data


def build(search, row):
    head = BeautifulSoup(row[0].get("text", ""), "lxml")
    a = head.select_one("a[href]")
    name = clean(htmllib.unescape(a.get_text(" ", strip=True))) if a else None
    if not name:
        return None
    name = re.sub(r"\*+$", "", name).strip()  # an asterisk marks awards the UVic Foundation funds
    url = a["href"]
    terms = clean(htmllib.unescape(" ".join(p.get_text(" ", strip=True) for p in head.select("p")))) or ""
    when = (clean(htmllib.unescape(row[1].get("text", ""))) if len(row) > 1 else "") or ""
    value = (clean(htmllib.unescape(row[2].get("text", ""))) if len(row) > 2 else "") or ""
    if search == "scholarships":
        dept, appl, renew, focus, kind = (tags(row[i]) for i in range(3, 8))
        levels_tag = []
    elif search == "fgsawards":
        kind_tags, dept = tags(row[4]), tags(row[5])
        appl, renew, kind = [], [], []
        focus = [t for t in kind_tags if t in FOCUS]
        levels_tag = [t for t in kind_tags if t in ("Masters", "PhD", "Undergraduate")]
    else:
        kind, dept = tags(row[3]), tags(row[4])
        appl, renew, focus, levels_tag = [], [], [], []
    money = re.sub(r"\|\s*Number:.*$", "", value).replace("Value:", "").strip()
    places = re.search(r"Number:\s*(\d+)", value)
    line, lo, hi, cur = money_line(money, "CAD", dollar="CAD") if re.search(r"\$\s?\d", money) else (None, None, None, None)
    opens, deadlines = dates(when)
    automatic = bool(re.search(r"no application required", when, re.I)) or "Not Required" in appl
    domestic, intl = audience(terms, "CA")
    if "International students" in focus:
        domestic, intl = False, True
    who = [FOCUS[f] for f in focus if f in FOCUS]
    levels = SEARCHES[search]
    if search == "bursaries" and re.search(r"\b(?:M\.A\.|M\.Sc\.|MA|MSc|master'?s|graduate students?|Ph\.?D|doctoral)\b", f"{name} {terms}") \
            and not re.search(r"undergraduate", f"{name} {terms}", re.I):
        levels = ["master", "phd"]
    if levels_tag:
        levels = sorted({"master" if t == "Masters" else "phd" if t == "PhD" else "bachelor" for t in levels_tag})
    stage = ("entrance" if "Entrance scholarship" in kind else "travel" if any("Travel" in k for k in kind) else
             "in_course" if any("In-course" in k for k in kind) else None)
    return record(
        SOURCE, f"/{search}/" + re.sub(r"[^a-z0-9]+", "-", url.rsplit("/", 1)[-1].lower().replace(".php", "")).strip("-"),
        name=name, url=url, apply_url=url, source_url=f"{BASE}/{search}", sponsor="University of Victoria", provider_type="university",
        institution="University of Victoria", provider_country="CA", host_countries=["CA"], levels=levels,
        fields=fields_in(f"{name} {terms} {' '.join(dept)}") or ["any"], domestic_only=domestic, intl_eligible=intl,
        category="bursary" if search == "bursaries" else category_of(name), application_mode="automatic" if automatic else "via_university",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None,
        opens_on=opens.isoformat() if opens else None, deadline=deadlines[0].isoformat() if deadlines else None,
        deadlines=[{"date": d.isoformat(), "label": "Application deadline"} for d in deadlines] if len(deadlines) > 1 else [],
        eligibility=terms[:2000] or None, description=terms[:600] or None, language="en",
        details={k: v for k, v in {"stage": stage, "departments": [d for d in dept if d != "Available to all"] or None,
                                   "renewable": True if renew == ["Yes"] else None, "places": int(places.group(1)) if places else None,
                                   "dates_rule": f"every year: {when}" if deadlines else None, "funded_by_uvic_foundation": True if "*" in a.get_text() else None,
                                   "restricted_to": "; ".join(who) if who else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": money if (lo or hi) else None, "deadline": when if deadlines else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=2.0)
    records, rejected, seen = [], [], set()
    for search in SEARCHES:
        raw = f.get(f"{BASE}/api/{search}?start=0&end=5000")  # one request: the whole list, as the page asks for it in pieces
        payload = json.loads(raw)
        flat = norm_for_match(htmllib.unescape(BeautifulSoup(htmllib.unescape(raw), "lxml").get_text(" "))).replace(" ", "")
        n = 0
        for row in rows(search, payload):
            r = build(search, row)
            if not r or r["source_ref"] in seen:
                continue
            seen.add(r["source_ref"])
            bad = check(r) + [f"evidence {k}" for k, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat]
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
            n += 1
        print(f"{search}: {n}")
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

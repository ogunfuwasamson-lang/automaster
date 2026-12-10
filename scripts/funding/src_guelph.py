"""The University of Guelph's award searches (www.uoguelph.ca/regweb/studentfinance/apps): undergraduate (awards),
diploma (dpawards) and graduate (grawards). Each search has A-to-Z browse pages, and each letter's page lists its awards
with their value, when they're awarded, how to apply, the deadline, who may hold them by citizenship (Canadian, permanent
resident or protected person, or not) and who they're for; each award also has its own page (`?id=`), used as its
address. robots.txt disallows nothing on these pages.
Usage: python3 -I src_guelph.py
"""
import os
import re
import string
import sys
from datetime import date

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TODAY, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, html_text, levels_in, money_line, record, write

SOURCE = "guelph"
BASE = "https://www.uoguelph.ca/regweb/studentfinance/apps"
APPS = {"awards": ["bachelor"], "dpawards": ["vocational"], "grawards": ["master", "phd"]}
META = {"name": "The University of Guelph's award searches", "url": f"{BASE}/awards", "publisher": "University of Guelph", "source_type": "university",
        "country": "CA", "terms": "robots.txt disallows nothing on these pages; the searches' A-to-Z browse pages"}
START = re.compile(r"^(.+?) \[([A-Z]\d{4})\]$")
LABELS = ("Value:", "Awarded:", "Application:", "Deadline:", "Citizenship:", "Donor(s):")
MONTHS = {m: i for i, m in enumerate(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
                                      "November", "December"], 1)}
RESTRICT = re.compile(r"(?:self-identif\w+ as|who identify as)[^.;]{0,120}|"
                      r"\b(?:Indigenous|First Nations|M[ée]tis|Inuit|Black|racialized|female|women)\s+(?:students?|applicants?|graduate students?)\b[^.;]{0,100}|"
                      r"\bmembers? of (?:the |a )?(?:Gryphons? |varsity |intercollegiate )?[\w ]{0,30}team\b[^.;]{0,80}|\bvarsity athletes?\b[^.;]{0,80}|"
                      r"\b(?:sons?|daughters?|children|dependants?|dependents?) of (?:a |an )?(?:employees?|members?|staff)[^.;]{0,100}", re.I)


def preferred(text, start):
    """whether the sentence holding a match, or the one before it, only gives the group preference ("Preference will be given
    to students from underrepresented groups. Underrepresented groups include ...")."""
    before = text[:start]
    one = before.rfind(". ")  # a list of groups runs on with semicolons, so only full stops end a sentence here
    two = before.rfind(". ", 0, one) if one > 0 else -1
    return bool(re.search(r"prefer|priority|underrepresented groups include", text[two + 1 if two >= 0 else 0:start], re.I))


def next_date(text):
    """'April 15' -> the next 15 April on or after today (the deadline comes round every year)."""
    m = re.match(r"([A-Z][a-z]+)\s+(\d{1,2})$", (text or "").strip())
    if not m or m.group(1) not in MONTHS:
        return None
    for y in (TODAY.year, TODAY.year + 1):
        try:
            d = date(y, MONTHS[m.group(1)], int(m.group(2)))
        except ValueError:
            return None
        if d >= TODAY:
            return d.isoformat()
    return None


def awards(html):
    """(name, id, {label: value}, eligibility) for each award on a letter's page."""
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body
    lines = [clean(x) for x in main.get_text("\n", strip=True).split("\n") if clean(x)]
    cur, key = None, None
    for line in lines:
        m = START.match(line)
        if m:
            if cur:
                yield cur
            cur, key = {"name": m.group(1), "id": m.group(2), "facts": {}, "about": []}, None
            continue
        if not cur:
            continue
        if line.startswith("Read Full Description for Award"):
            yield cur
            cur, key = None, None
        elif line in LABELS:
            key = line
            cur["facts"].setdefault(key, [])
        elif key == "Citizenship:" and re.fullmatch(r"(?:Non-)?Canadian-PR-PP", line):
            cur["facts"][key].append(line)
        elif key in ("Value:", "Awarded:", "Application:", "Donor(s):") or (key == "Deadline:" and not cur["facts"].get(key)):
            cur["facts"][key].append(line)  # these can run over several lines ("Need-Based Travel Grant Application", "Apply By Letter")
        else:
            key = None
            cur["about"].append(line)
    if cur:
        yield cur


def build(a, app, page):
    facts = {k: " ".join(v) for k, v in a["facts"].items()}
    about = clean(" ".join(a["about"])) or ""
    value = facts.get("Value:", "")
    line, lo, hi, cur = money_line(value, "CAD", dollar="CAD") if value else (None, None, None, None)
    places = re.match(r"(\d+) awards? of", value)
    citizenship = set(a["facts"].get("Citizenship:", []))
    if citizenship == {"Canadian-PR-PP"}:
        domestic, intl = True, False
    elif citizenship == {"Non-Canadian-PR-PP"}:
        domestic, intl = False, True
    elif citizenship:
        domestic, intl = False, True  # open to both
    else:
        domestic, intl = None, None
    deadline = next_date(facts.get("Deadline:"))
    how = facts.get("Application:", "")
    automatic = bool(re.search(r"No Application Required", how, re.I))
    levels = APPS[app]
    if app == "grawards":
        levels = sorted(set(levels_in(about)) & {"master", "phd"}) or levels
    who = next((m for m in RESTRICT.finditer(about) if not preferred(about, m.start())), None)
    stage = "entrance" if re.search(r"\b(?:entering|admission|first year of study|graduating from (?:a |an )?(?:Ontario )?(?:secondary|high) school)\b", about, re.I) else "in_course"
    url = f"{BASE}/{app}?id={a['id']}"
    return record(
        SOURCE, f"/{app}/{a['id']}", name=a["name"], url=url, apply_url=url, source_url=page, sponsor="University of Guelph", provider_type="university",
        institution="University of Guelph", provider_country="CA", host_countries=["CA"], levels=levels, fields=fields_in(f"{a['name']} {about}") or ["any"],
        domestic_only=domestic, intl_eligible=intl, category=category_of(a["name"]), application_mode="automatic" if automatic else "via_university",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None, deadline=deadline,
        eligibility=about[:2000] or None, description=about[:600] or None, language="en",
        details={k: v for k, v in {"stage": stage, "award_id": a["id"], "places": int(places.group(1)) if places else None,
                                   "awarded": facts.get("Awarded:"), "how_to_apply": how or None,
                                   "deadline_rule": f"every year by {facts['Deadline:']}" if deadline else None,
                                   "citizenship": sorted(citizenship) or None, "restricted_to": clean(who.group(0))[:300] if who else None}.items() if v},
        evidence={k: v for k, v in {"name": f"{a['name']} [{a['id']}]", "amount": value if (lo or hi) else None,
                                    "deadline": facts.get("Deadline:") if deadline else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    records, rejected, seen = [], [], set()
    for app in APPS:
        n = 0
        for letter in string.ascii_uppercase:
            page = f"{BASE}/{app}?letter={letter}"
            try:
                html = f.get(page)
            except (HTTPError, Blocked) as e:
                rejected.append({"source_ref": f"/{app}?letter={letter}", "name": None, "problems": [str(e)]})
                continue
            text = html_text(html) or ""
            for a in awards(html):
                if (app, a["id"]) in seen:
                    continue
                seen.add((app, a["id"]))
                r = build(a, app, page)
                bad = check(r, text)
                (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
                n += 1
        print(f"{app}: {n} awards")
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Western University's award search (studentservices.uwo.ca/secure/Awards): the page the search opens on lists every
award in one table, one row each, with its terms, value ("Value: 2 at $3,100"), yearly deadline ("APPLY BY: SEPTEMBER
30"), criteria tags (ADMISSION, FINANCIAL NEED, ONTARIO RESIDENT, INTERNATIONAL STUDENT ONLY, ...) and how to apply. The
search covers undergraduate, professional (medicine, dentistry, law, education) and continuing studies awards; graduate
awards are in a separate database. Its list of outside awards (externalAwards.cfm: other organisations' scholarships
and bursaries, each with its value, field, deadline and the organisation's own page) is read too, as awards Western lists.
The pages' address says "secure", but they are public and robots.txt disallows only scheduled tasks.
Usage: python3 -I src_western.py
"""
import os
import re
import sys
from datetime import date

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TODAY, Fetcher, category_of, check, clean, fields_in, levels_in, money_line, norm_for_match, parse_date, record, write

SOURCE = "western"
PAGE = "https://studentservices.uwo.ca/secure/Awards/awardMain.cfm"
EXTERNAL = "https://studentservices.uwo.ca/secure/Awards/externalAwards.cfm"
LABELS = ("Value:", "Field of Study:", "For full details please visit:", "Application Deadline:")
META = {"name": "Western University's award search", "url": PAGE, "publisher": "Western University", "source_type": "university", "country": "CA",
        "terms": "robots.txt (studentservices.uwo.ca) disallows only /ScheduledTasks/; the search's own page lists every award"}
MONTHS = {m: i for i, m in enumerate(["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER",
                                      "NOVEMBER", "DECEMBER"], 1)}
VALUE = re.compile(r"Value:\s*([^\n]+)")
EACH = re.compile(r"(\d+)\s+at\s+\$\s?([\d,]+(?:\.\d\d)?)", re.I)
UPTO = re.compile(r"(?:up to|maximum of|to a maximum of)\s+\$\s?([\d,]+)", re.I)
DOLLARS = re.compile(r"\$\s?([\d,]+(?:\.\d\d)?)")
HOME = {"ONTARIO RESIDENT", "CANADIAN CITIZEN", "PERMANENT RESIDENT", "ATLANTIC CANADA"}
SPORTS = {"BASKETBALL", "CROSS COUNTRY", "FOOTBALL TEAM", "HOCKEY", "RUGBY", "SOCCER", "SQUASH", "SWIMMING", "TENNIS", "TRACK AND FIELD",
          "VOLLEYBALL", "WATERPOLO", "WRESTLING", "STUDENT ATHLETE", "ATHLETIC ACTIVITIES"}
WHO = {"INDIGENOUS STUDENTS": "Indigenous students", "FIRST NATIONS": "First Nations students", "SELF-IDENTIFIES AS BLACK": "students who self-identify as Black",
       "FEMALE": "women", "STUDENT WITH DISABILITY": "students with a disability", "DEPENDENT SCHOLARSHIP": "dependants of the donor's employees or members",
       "WESTERN STAFF": "Western staff and their families", "UWOSA DEPENDENT": "dependants of UWOSA members", "VETERAN DEPENDENTS": "dependants of veterans",
       "CANADIAN MILITARY": "members of the Canadian military", "IMMIGRATED TO CANADA": "students who immigrated to Canada", "LDN HYDRO FAMILY": "London Hydro families",
       "MEDICAL RESIDENT": "medical residents", "SENIOR CITIZEN": "senior citizens"}


def next_date(text):
    """'SEPTEMBER 30' -> the next 30 September on or after today (the deadline comes round every year)."""
    m = re.match(r"([A-Z]+)\s+(\d{1,2})$", (text or "").strip().upper())
    if not m or m.group(1) not in MONTHS:
        return None
    mo, d = MONTHS[m.group(1)], int(m.group(2))
    for y in (TODAY.year, TODAY.year + 1):
        try:
            if date(y, mo, d) >= TODAY:
                return date(y, mo, d).isoformat()
        except ValueError:
            return None
    return None


def rows(html):
    s = BeautifulSoup(html, "lxml")
    for tr in s.select("table tr[id]"):
        tds = tr.find_all("td", recursive=False)
        if len(tds) < 4:
            continue
        body = tds[1]
        tags = [clean(li.get_text(" ", strip=True)) for li in body.select("li")]
        how = [clean(a.get_text(" ", strip=True)) for a in body.select("h6 a")]
        for h in body.select("h5, h6"):
            h.extract()
        yield {"id": tr["id"], "name": clean(tds[0].get_text(" ", strip=True)), "text": body.get_text("\n", strip=True), "tags": tags, "how": how,
               "deadline": clean(tds[2].get_text(" ", strip=True)), "needs": clean(tds[3].get_text(" ", strip=True))}


def build(a):
    text = a["text"]
    value = VALUE.search(text)
    v = value.group(1).strip() if value else ""
    terms = clean(re.sub(r"\n?(?:Value|Effective):[^\n]*", "", text)) or ""
    each, upto = EACH.search(v), UPTO.search(v)
    lo = hi = places = None
    if each:
        places, lo = int(each.group(1)), float(each.group(2).replace(",", ""))
        hi = lo
    elif upto:
        hi = float(upto.group(1).replace(",", ""))
    elif len(DOLLARS.findall(v)) == 1:
        lo = hi = float(DOLLARS.search(v).group(1).replace(",", ""))
    tags = set(a["tags"])
    entrance = "ADMISSION" in tags
    medical = bool(re.search(r"Doctor of Medicine|MD program|medical students?|Schulich School of Medicine|Doctor of Dental|DDS", terms))
    levels = [] if medical else (sorted(set(levels_in(terms)) & {"bachelor", "master", "phd"}) or ["bachelor"])
    domestic = True if tags & HOME else (False if "INTERNATIONAL STUDENT ONLY" in tags else None)
    intl = False if domestic else (True if "INTERNATIONAL STUDENT ONLY" in tags else None)
    who = [WHO[t] for t in sorted(tags) if t in WHO]
    sports = sorted(t.title() for t in tags & SPORTS)
    if sports:
        who.append("student athletes" + (f" ({', '.join(s for s in sports if s not in ('Student Athlete', 'Athletic Activities'))})"
                                         if any(s not in ("Student Athlete", "Athletic Activities") for s in sports) else ""))
    deadline = next_date(a["deadline"])
    return record(
        SOURCE, "/" + a["id"], name=a["name"], url=f"{PAGE}#{a['id']}", apply_url=PAGE, source_url=PAGE, sponsor="Western University",
        provider_type="university", institution="Western University", provider_country="CA", host_countries=["CA"], levels=levels,
        fields=fields_in(f"{a['name']} {terms}") or ["any"], nationalities=["HK"] if "HONG KONG RESIDENT" in tags else [],
        domestic_only=domestic, intl_eligible=intl, category=category_of(a["name"]), application_mode="via_university" if a["how"] else "automatic",
        amount_min=lo, amount_max=hi, currency="CAD" if (lo or hi) else None, amount_note=f"Value: {v}" if v else None,
        deadline=deadline, documents=["essay"] if "ESSAY" in (a["needs"] or "") else [], eligibility=terms[:2000] or None,
        description=terms[:600] or None, language="en",
        details={k: x for k, x in {"stage": "entrance" if entrance else "in_course", "criteria": sorted(tags) or None, "places": places,
                                   "deadline_rule": f"every year by {a['deadline'].title()}" if deadline else None,
                                   "how_to_apply": ", ".join(a["how"]) or None, "need_based": True if "FINANCIAL NEED" in tags else None,
                                   "restricted_to": "; ".join(who) if who else None,
                                   "ontario_residency": True if "ONTARIO RESIDENT" in tags else None}.items() if x},
        evidence={k: x for k, x in {"name": a["name"], "amount": f"Value: {v}" if (lo or hi) else None,
                                    "deadline": a["deadline"] if deadline else None}.items() if x},
        review_state="auto_verified",
    )


def external(html):
    """the outside awards: label -> value pairs in each row's second cell."""
    s = BeautifulSoup(html, "lxml")
    for i, tr in enumerate(s.select("table tr")):
        tds = tr.find_all("td", recursive=False)
        if len(tds) < 2:
            continue
        parts = [clean(x) for x in tds[1].get_text("\n", strip=True).split("\n") if clean(x)]
        name = clean(re.sub(r"\?{2,}", "", tds[0].get_text(" ", strip=True)))  # characters the page can't show come out as "??"
        if not name or not any(p in LABELS for p in parts):
            continue
        facts, key = {}, None
        for p in parts[1:]:
            if p in LABELS:
                key = p
            elif key:
                facts.setdefault(key, []).append(p)
        link = next((a["href"] for a in tds[1].select("a[href]") if a["href"].startswith("http")), None)
        yield name, {k: " ".join(v) for k, v in facts.items()}, link


def build_external(name, facts, link):
    value = facts.get("Value:") or ""
    line, lo, hi, cur = money_line(value, "CAD", dollar="CAD") if value else (None, None, None, None)
    dl = facts.get("Application Deadline:") or ""
    deadline = parse_date(re.sub(r",(?=\d)", ", ", dl).rstrip("."))
    field = facts.get("Field of Study:") or ""
    return record(
        SOURCE, "/external/" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:80], name=name, url=link or EXTERNAL, apply_url=link or EXTERNAL,
        source_url=EXTERNAL, sponsor=name, provider_type="other", provider_country="CA", host_countries=["CA"], levels=[],
        fields=fields_in(f"{name} {field}") or ["any"], category=category_of(name), application_mode="external",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None, deadline=deadline,
        description=f"An outside award Western University lists for its students. Field of study: {field}" if field else
        "An outside award Western University lists for its students.", language="en",
        details={k: x for k, x in {"stage": "external", "listed_by": "Western University", "field_of_study": field or None}.items() if x},
        evidence={k: x for k, x in {"name": name, "amount": value if (lo or hi) else None, "deadline": dl if deadline else None}.items() if x},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=2.0)
    html = f.get(PAGE)
    flat = norm_for_match(BeautifulSoup(html, "lxml").get_text(" ", strip=True)).replace(" ", "")  # checked once for the whole list
    records, rejected, names = [], [], {}
    for a in rows(html):
        if not a["name"]:
            continue
        r = build(a)
        bad = check(r) + [f"evidence {k}" for k, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat]
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    outside = f.get(EXTERNAL)
    flat_out = norm_for_match(BeautifulSoup(outside, "lxml").get_text(" ", strip=True)).replace(" ", "")
    n_out = 0
    for name, facts, link in external(outside):
        r = build_external(name, facts, link)
        if any(x["source_ref"] == r["source_ref"] for x in records):
            continue
        bad = check(r) + [f"evidence {k}" for k, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat_out]
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        n_out += 0 if bad else 1
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({n_out} outside awards), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

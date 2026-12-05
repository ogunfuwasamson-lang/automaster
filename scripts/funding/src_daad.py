"""DAAD's two scholarship databases (German Academic Exchange Service, www2.daad.de): every programme for coming to
Germany (database "a", in English) and every programme for going abroad from Germany (database "d", in German, labelled
domestic-only). The lists, countries, levels, subjects and per-country deadlines come from the data files the database
pages load; the amount, duration, eligibility and documents from each programme's own page, and every quoted fact is
checked against that page. www2.daad.de has no robots.txt (404), so nothing is disallowed.
Usage: python3 -I src_daad.py [max_per_database]
"""
import json
import os
from datetime import timedelta
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Fetcher, HTTPError, category_of, check, clean, iso, levels_in, money_line, parse_date, parse_money, period_in, record, requirements_in,
                    sections, write)

SOURCE = "daad"
DATA = "https://www2.daad.de/bundles/daadstipendiendatenbanklsh/data/{db}/js/{name}.js"
PAGES = {"a": "https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/",
         "d": "https://www2.daad.de/ausland/studieren/stipendium/de/70-stipendien-finden-und-bewerben/"}
META = {"name": "DAAD scholarship databases", "url": PAGES["a"], "publisher": "DAAD (German Academic Exchange Service)", "source_type": "database",
        "country": "DE", "terms": "www2.daad.de has no robots.txt (404): nothing disallowed; public listings"}

LEVEL = {1: "bachelor", 3: "master", 4: "phd", 2: "postdoc", 5: "faculty"}
PURPOSE = {1: "study", 2: "research", 3: "language_course", 4: "internship", 5: "teaching"}
FIELDS = {"A": ["arts_humanities"], "B": ["business_law", "social_sciences"], "C": ["natural_sciences"], "D": ["health"], "E": ["agriculture"],
          "F": ["engineering"], "G": ["arts_humanities", "services"]}
# section titles, English (database a) and German (database d)
SEC = {
    "objective": ["objective", "programme description", "zielsetzung", "programmziel", "beschreibung des programms", "ziel des programms"],
    "who": ["who can apply?", "target group", "wer kann sich bewerben?", "zielgruppe", "wer wird gefördert?"],
    "what": ["what can be funded?", "what is supported?", "was wird gefördert?"],
    "duration": ["duration of the funding", "duration of funding", "duration", "dauer der förderung", "laufzeit", "förderdauer"],
    "value": ["value", "scholarship value", "höhe der förderung", "stipendienleistungen", "stipendienleistung", "leistungen", "förderleistungen"],
    "requirements": ["what requirements must be met?", "academic requirements", "welche voraussetzungen müssen erfüllt sein?", "bewerbungsvoraussetzungen",
                     "voraussetzungen"],
    "language": ["language skills", "sprachkenntnisse"],
    "deadline": ["application deadline", "bewerbungsschluss", "bewerbungstermin", "bewerbungsfrist", "bewerbungstermine"],
    "documents": ["application documents", "application papers", "bewerbungsunterlagen", "hinweis zu den bewerbungsunterlagen"],
    "count": ["number of scholarships", "anzahl der stipendien"],
    "selection": ["selection", "auswahl", "auswahlverfahren", "auswahlkriterien"],
    "contact": ["contact and consulting", "kontakt und beratung", "kontakt und weitere informationen", "information and advisory centres",
                "information and advice centres", "more detailed information", "weitere informationen"],
}
WORLD_SHARE = 0.8
STALE = (TODAY - timedelta(days=365)).isoformat()  # a programme listing at least this share of all countries is open to all but the ones it leaves out


def taffy(f, db, name):
    text = f.get(DATA.format(db=db, name=name))
    m = re.search(r"TAFFY\((\[.*\])\)", text, re.S)
    return json.loads(m.group(1)) if m else []


def cut(text, n):
    t = clean(text)
    return t[:n] if t else None


def date_snippet(line, width=70):
    """the words around the first date in a line, so a deadline's label is the page's own words and short."""
    m = re.search(r"\d{1,2}[./]\d{1,2}[./]20\d{2}|20\d{2}-\d{2}-\d{2}|\d{1,2}\.?\s+[^\W\d_]{3,9}\.?,?\s+20\d{2}|[^\W\d_]{3,9}\.?\s+\d{1,2},?\s+20\d{2}", line)
    if not m:
        return cut(line, 160)
    a, b = max(0, m.start() - width), min(len(line), m.end() + width)
    return clean(line[a:b])


def section(secs, key):
    names = SEC[key]
    for h, t in secs:
        if h and h.lower().strip(" :") in names and t:
            return t
    return None


def first_line_with(text, rx):
    for line in (text or "").split("\n"):
        if re.search(rx, line):
            return line
    return None


def sponsor_of(p, name):
    if p.get("isDaad"):
        return "DAAD (German Academic Exchange Service)"
    head = name.split(":")[0].strip() if ":" in name else None
    # "German Bundestag: International Parliamentary Scholarships" names its funder first; "PERSEUS PhD positions in
    # the areas: ..." doesn't (4 dec 2026 review): only a short head without a sentence's small words is a funder
    if head and len(head.split()) <= 7 and not re.search(r"\b(in the|for the|positions?|programme for|im bereich|für)\b", head, re.I):
        return head
    return None


def funders_of(p):
    logos = p.get("logos") or []
    logos = list(logos.values()) if isinstance(logos, dict) else logos  # a list, or an object keyed by position
    return [x.get("nameEn") or x.get("nameDe") for x in logos if isinstance(x, dict) and (x.get("nameEn") or x.get("nameDe"))]


def provider_type_of(p, sponsor):
    if p.get("isDaad"):
        return "government"  # a publicly funded agency of Germany's universities, financed mainly by federal ministries
    t = (sponsor or "").lower()
    if re.search(r"stiftung|foundation|fondation|fund\b", t):
        return "foundation"
    if re.search(r"ministr|bundes|federal|government|regierung|embassy|botschaft", t):
        return "government"
    if re.search(r"universit|hochschule|college|institut", t):
        return "university"
    return "other"


def convert(db, p, detail_html, lookups):
    soup = BeautifulSoup(detail_html, "lxml")
    root = soup.select_one(".stipdb-detail") or soup.select_one("#content") or soup
    page_text = clean((soup.select_one("#content") or soup).get_text(" ", strip=True)) or ""  # with the title, which sits above the detail
    secs = sections(soup, within=root)
    en = db == "a"
    title = soup.select_one("#content h2")
    title = clean(re.sub(r"\s*•\s*DAAD\s*$", "", title.get_text(" ", strip=True))) if title else None
    name = title or clean(p.get("programmnameEn" if en else "programmnameDe") or p.get("nameEn" if en else "nameDe"))
    url = f"{PAGES[db]}?detail={p['sapProgid']}"
    sponsor = sponsor_of(p, name)
    value = section(secs, "value")
    amount_line, lo, hi, cur = money_line(value, "EUR")
    amount_line = amount_line or (first_line_with(value, r"\d") if value else None)
    who = section(secs, "who")
    reqs = section(secs, "requirements")
    lang = section(secs, "language")
    duration = section(secs, "duration")
    objective = section(secs, "objective") or (p.get("introduction") or {}).get("en" if en else "de")
    what = section(secs, "what")
    deadline_text = section(secs, "deadline")
    count_text = section(secs, "count")
    m = re.search(r"\b(\d{1,4})\b", count_text or "")
    awards = int(m.group(1)) if m and not re.search(r"\b(19|20)\d{2}\b", m.group(0)) else None
    docs_text = section(secs, "documents")
    contact = section(secs, "contact")

    # the database's "status" is who may apply (graduates, doctoral candidates...), not what's funded: a graduate may
    # apply for a doctorate. the programme's own words say what it funds; the status list is the fallback
    said = set(levels_in(" ".join(x for x in [name, objective, what] if x))) & {"bachelor", "master", "phd", "postdoc"}
    levels = sorted(said) if said else sorted({LEVEL[x] for x in p.get("status") or [] if x in LEVEL})
    groups = p.get("subjectGrps") or []
    fields = ["any"] if len(set(groups)) >= 7 else sorted({f for g in groups for f in FIELDS.get(g, [])})
    purposes = sorted({PURPOSE[x] for x in p.get("intentions") or [] if x in PURPOSE})

    nationalities, excluded, hosts = [], [], ["DE"]
    if en:
        listed = {lookups["origin"][o] for o in p.get("origin") or [] if lookups["origin"].get(o)}
        everyone = {v for v in lookups["origin"].values() if v} - {"DE"}
        if len(listed) >= WORLD_SHARE * len(everyone):
            excluded = sorted(everyone - listed)
        else:
            nationalities = sorted(listed)
    else:
        hosts = sorted({lookups["target"][t] for t in p.get("target") or [] if lookups["target"].get(t)})

    deadlines = []
    if en:
        dl = lookups["deadlines"].get(p["sapProgid"]) or {}
        for oid, entries in (dl.get("countries") or {}).items() if isinstance(dl.get("countries"), dict) else []:
            code = lookups["origin"].get(int(oid))
            for e in entries:
                text = clean(re.sub(r"<br\s*/?>", " ", e.get("en") or e.get("de") or ""))
                d = parse_date(text)
                if d and d >= STALE:  # from the deadlines file the page loads, per country; rounds over a year old are left out
                    deadlines.append({"date": d, "label": cut(text, 160), "country": code, "from": "deadlines.js"})
    for line in (deadline_text or "").split("\n"):
        d = parse_date(line)
        if d and not any(x["date"] == d for x in deadlines):
            deadlines.append({"date": d, "label": date_snippet(line)})
    deadlines.sort(key=lambda x: (x["date"], x.get("country") or ""))

    documents = []
    for line in (docs_text or "").split("\n"):
        line = clean(line)
        if line and 3 < len(line) < 180 and not line.endswith(":") and not re.match(r"^(after|nach|please|bitte|the |die |der |applicants?)\b", line, re.I):
            documents.append(line)
    elig = "\n".join(x for x in [who, reqs] if x) or None
    req = requirements_in("\n".join(x for x in [who, reqs, lang] if x))
    m = re.search(r"\b(\d{1,2})\s*(?:-|–|to|bis)\s*(\d{1,2})\s*(?:months|monate)", duration or "", re.I) or \
        re.search(r"\b(\d{1,2})\s*(?:months|monate)", duration or "", re.I)
    months = int(m.group(m.lastindex)) if m else None
    if not months:
        m = re.search(r"\b(\d)\s*(?:years|jahre)\b", duration or "", re.I)
        months = int(m.group(1)) * 12 if m else None
    full = bool(re.search(r"(monthly|a month|per month|monatlich|pro monat)", value or "", re.I) and re.search(r"(travel|reise)", value or "", re.I)
                and re.search(r"(insurance|versicherung)", value or "", re.I))
    covers = sorted({k for k, rx in {"stipend": r"month|monat", "travel": r"travel|reise", "insurance": r"insurance|versicherung",
                                     "tuition": r"tuition|studiengebühr", "research": r"research allowance|forschungskosten|study allowance|studienkosten",
                                     "language_course": r"language course|sprachkurs", "family": r"family|familie|rent subsidy|mietzuschuss"}.items()
                     if re.search(rx, value or "", re.I)})
    emails = sorted({e.rstrip(".") for e in EMAIL.findall("\n".join(x for x in [contact, deadline_text, page_text] if x))})
    evidence = {k: v for k, v in {"name": name, "amount": amount_line, "eligibility": (who or "")[:300] or None,
                                  "duration": (duration or "").split("\n")[0][:300] or None,
                                  "deadline": next((d["label"] for d in deadlines if not d.get("from")), None)}.items() if v}
    text_all = " ".join(x for x in [name, objective, what, value] if x)
    return record(
        SOURCE, f"{db}-{p['sapProgid']}",
        name=name,
        url=url,
        source_url=url,
        sponsor=sponsor,
        provider_type=provider_type_of(p, sponsor),
        provider_country="DE",
        host_countries=hosts,
        levels=levels,
        fields=fields,
        nationalities=nationalities,
        nationalities_excluded=excluded,
        domestic_only=not en,
        intl_eligible=en,
        category=category_of(name) if category_of(name, default="") else ("other" if purposes == ["internship"] else category_of(text_all)),
        amount_min=lo,
        amount_max=hi,
        currency=cur,
        amount_period=period_in(amount_line) if amount_line else None,
        amount_note=cut(value, 1000),
        covers=covers,
        full_funding=full or None,
        duration_months=months,
        awards_count=awards,
        deadlines=deadlines,
        rolling=bool(deadline_text and re.search(r"\b(any time|at any time|jederzeit|laufend|ongoing|rolling)\b", deadline_text, re.I)),
        application_mode="direct",
        requirements=req,
        documents=documents[:25],
        description=clean("\n".join(x for x in [objective, what] if x)),
        eligibility=elig,
        contact_emails=emails,
        language="en" if en else "de",
        details={"database": "to Germany" if en else "from Germany", "purposes": purposes, "programme_type": p.get("programmtypId"),
                 "daad": bool(p.get("isDaad")), "sap_progid": p["sapProgid"], "nationality_basis": "country you live in and apply from" if en else None,
                 "applicants": None if en else "students, graduates and researchers at German universities, mostly German citizens",
                 "funders": funders_of(p) or None,
                 "duration_text": cut(duration, 500), "selection": cut(section(secs, "selection"), 500),
                 "language_text": cut(lang, 800), "deadline_text": cut(deadline_text, 800)},
        evidence=evidence,
        review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    for db in ("a", "d"):
        progs = taffy(f, db, "scholarships")
        if db == "a":
            origin = {o["id"]: iso(o.get("nameEn")) for o in taffy(f, db, "origin")}
            target = {}
            deadlines = {x["id"]: x for x in taffy(f, db, "deadlines")}
        else:
            target = {t["id"]: iso(t.get("nameEn")) or iso(t.get("nameDe")) for t in taffy(f, db, "targets")}
            origin, deadlines = {}, {}
        missing = [k for k, v in {**origin, **target}.items() if not v]
        if missing:
            print(f"{db}: {len(missing)} country ids without an ISO code: {missing[:20]}")
        lookups = {"origin": origin, "target": target, "deadlines": deadlines}
        for i, p in enumerate(progs[:limit] if limit else progs, 1):
            if re.match(r"^(wichtiger hinweis|important (note|notice))", (p.get("nameEn") or p.get("nameDe") or "").lower()):
                continue  # a notice the database shows among the programmes, not a programme
            url = f"{PAGES[db]}?detail={p['sapProgid']}"
            try:
                html = f.get(url)
            except HTTPError as e:
                rejected.append({"source_ref": f"{db}-{p['sapProgid']}", "name": p.get("nameEn") or p.get("nameDe"), "problems": [str(e)]})
                continue
            r, page_text = convert(db, p, html, lookups)
            bad = check(r, page_text)
            (rejected if bad else records).append(r if not bad else {"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
            if i % 25 == 0:
                print(f"{db}: {i}/{len(progs)}")
    write(SOURCE, META, records, rejected)
    print(f"fetched {f.fetched} pages")


if __name__ == "__main__":
    main()

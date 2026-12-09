"""The University of Manchester's scholarships for international students (manchester.ac.uk):
- the Global Futures Scholarships, from each country's own page (linked from the scheme's page): for each award, its
  level, value, the countries it's for, its rounds and deadlines and the courses it excludes. Several country pages
  carry the same award (the African undergraduate one is on seven), so an award is kept once, with every page it's on;
- the Equity and Merit Scholarships (master's, for six African countries; full tuition, and airfares, living costs and
  visa for study in Manchester);
- the Humanitarian Scholarships (undergraduate, for people displaced by armed conflict).
GREAT and Chevening awards on the same pages are left to their own sources. robots.txt disallows only the content
libraries, the search and campaign pages.
Usage: python3 -I src_manchester.py
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COUNTRIES, REGIONS, TODAY, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, html_text, iso, money_line,
                    parse_date, record, slugify, write)

SOURCE = "manchester"
BASE = "https://www.manchester.ac.uk"
HUB = f"{BASE}/study/international/finance-and-scholarships/funding/global-futures-scholarship/"
EQUITY = f"{BASE}/study/masters/fees-and-funding/masters-student-funding/equity-merit-scholarships/"
HUMANITARIAN = f"{BASE}/study/international/finance-and-scholarships/funding/humanitarian-scholarship/"
META = {"name": "The University of Manchester's scholarships for international students", "url": f"{BASE}/study/international/finance-and-scholarships/funding/",
        "publisher": "The University of Manchester", "source_type": "university", "country": "GB",
        "terms": "robots.txt disallows only content libraries, the search and campaign pages; pages reached from the funding pages"}
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
DAYS = "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday"
DATE = rf"(?:(?:{DAYS}),? )?\d{{1,2}} (?:{MONTHS}) 20\d{{2}}"
REGION_WORDS = [("South East Asia", r"South[- ]?East Asia|Southeast Asia"), ("South Asia", r"\bSouth Asia"), ("North America", r"North America"),
                ("Africa", r"\bAfrica(?:n)?\b")]
STOPS = ("\nGREAT Scholarship", "\nChevening", "\nFor PhDs", "\nPHD Funding", "\nPhD funding", "\nCareers and alumni")
VALUE = [re.compile(rf"[^.\n]*{k}[^.\n]*£\s?[\d,]+[^.\n]*", re.I) for k in
         (r"\bThe value of", r"\bEach award comprises", r"\bscholarships? (?:of|worth)", r"\bawards? (?:of|worth)")]
TUITION_ONLY = re.compile(r"[^.\n]*discount on (?:published )?(?:overseas|international) tuition fees[^.\n]*", re.I)
FORM_EMAILED = re.compile(r"[^.\n]*(?:form will be emailed|emailed (?:automatically )?to all eligible)[^.\n]*", re.I)
AFRICA = set(REGIONS["africa"]) if isinstance(REGIONS.get("africa"), (list, set, tuple)) else set()


def cut(s, n):
    s = clean(s) if s else None
    return s[:n] if s else None


def text_of(html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.select_one("#content") or s.body or s
    return main.get_text("\n", strip=True).translate({0xA0: " ", 0x202F: " ", 0x2009: " "})  # some pages put non-breaking spaces inside dates


def names_in(sentence):
    """the countries named in a list such as 'Botswana, Ghana, Kenya and Zimbabwe' (or '... or Zimbabwe')."""
    out = []
    for part in re.split(r",|;|:|\band\b|\bor\b", sentence):
        code = iso(part.strip(" .()'’"))
        if code and code != "GB" and code not in out:
            out.append(code)
    return out


def domiciled(block):
    """the countries in the block's 'domiciled in ...' sentences (all of them name the same award's countries)."""
    found = []
    for m in re.finditer(r"domiciled in(?: the following countries)?:?\s*([^.\n]+)", block):
        found += [c for c in names_in(m.group(1)) if c not in found]
    return found


def deadlines_in(block):
    """the scholarship application deadlines: dates after 'by' in sentences about applying or submitting the form, not
    the dates decisions are sent or other conditions (the UCAS firm choice)."""
    out = []
    joined = re.sub(r"\b(by|[Dd]eadline to apply:?)\n", r"\1 ", block)  # "... form by" / "Friday, 14 May 2027."
    for sentence in re.split(r"(?<=\.)\s+|\n", joined):
        if not re.search(r"\b(apply|application form|submit)", sentence, re.I) or re.search(r"notif|decision", sentence, re.I):
            continue
        label = re.match(r"(Round \w+):", sentence)
        for d in re.findall(rf"(?:\bby|[Dd]eadline to apply:?)\s+({DATE})", sentence):
            iso_d = parse_date(re.sub(rf"^(?:{DAYS}),?\s*", "", d))
            if iso_d and all(x["date"] != iso_d for x in out):
                out.append({"date": iso_d, "label": label.group(1) if label else "Scholarship application", "quote": d})
    return sorted(out, key=lambda x: x["date"])


def between(block, start, ends):
    m = re.search(start, block)
    if not m:
        return None
    rest = block[m.end():]
    stop = min([i for i in (rest.find(e) for e in ends) if i >= 0] or [len(rest)])
    return rest[:stop].strip()


def global_futures(url, html):
    """the Global Futures awards on one country page: [(level, block text)]."""
    t = text_of(html)
    i = t.find("Global Futures Scholarships 20")
    if i < 0:
        return t, []
    end = min([j for j in (t.find(s, i + 30) for s in STOPS) if j >= 0] or [len(t)])
    gf = t[i:end]
    parts = re.split(r"\n(?=(?:Undergraduate awards|Master[’']s awards)\n)", gf)
    blocks = [("bachelor" if p.startswith("Undergraduate") else "master", p) for p in parts[1:]]
    if not blocks:
        head = parts[0]
        level = "master" if re.search(r"master[’']s", head, re.I) and not re.search(r"undergraduate", head, re.I) else (
            "bachelor" if re.search(r"undergraduate", head, re.I) and not re.search(r"master[’']s", head, re.I) else None)
        if level:
            blocks = [(level, head)]
    return t, blocks


def region_of(block, countries):
    """what the page calls the award's area ("South East Asia", "Africa"), or the country when it is for one."""
    if len(countries) == 1:
        return COUNTRIES[countries[0]]["name"]
    for label, rx in REGION_WORDS:
        if re.search(rx, block) and (label != "Africa" or set(countries) <= AFRICA):
            return label
    names = [COUNTRIES[c]["name"] for c in countries]
    return ", ".join(names[:-1]) + " and " + names[-1]


def gf_record(url, level, block, page_text, countries, extra):
    value = next((m.group(0).strip() for rx in VALUE for m in [rx.search(block)] if m), None)
    line, lo, hi, cur = money_line(value, "GBP", dollar=None) if value else (None, None, None, None)
    dates = deadlines_in(block)
    upcoming = [d for d in dates if d["date"] >= TODAY.isoformat()]
    label = "undergraduate" if level == "bachelor" else "master's"
    place = region_of(block, countries)
    name = f"Global Futures Scholarship for {place} ({label})"
    elig = between(block, r"\n(?:Summary of )?[Ee]ligibility criteria\n", ["\nNot eligible\n", "\nHow to apply\n"]) or block
    not_eligible = between(block, r"\nNot eligible\n", ["\nThe above is", "\nThe application form", "\nHow to apply", "\nPlease note"])
    tuition = TUITION_ONLY.search(block)
    form = FORM_EMAILED.search(block)
    deadline = upcoming[0] if upcoming else None
    r = record(
        SOURCE, f"/global-futures/{'ug' if level == 'bachelor' else 'pgt'}/{slugify(place)}",
        name=name, url=url, apply_url=url, source_url=url, sponsor="The University of Manchester", provider_type="university",
        institution="The University of Manchester", provider_country="GB", host_countries=["GB"], levels=[level], fields=["any"],
        nationalities=countries, domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
        covers=["tuition"] if tuition else [], amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=line,
        deadline=deadline["date"] if deadline else None, deadlines=[{"date": d["date"], "label": d["label"]} for d in dates],
        status="closed" if dates and not upcoming else None, eligibility=cut(elig, 2000), description=cut(block.split("\n", 2)[1] if "\n" in block else block, 600),
        language="en",
        details={k: v for k, v in {"not_eligible": cut("; ".join(x.rstrip(".;") for x in not_eligible.split("\n")), 800) if not_eligible else None,
                                   "how_to_apply": cut(form.group(0), 300) if form else None,
                                   "nationality_rule": "domicile (where the applicant has predominantly lived for the last three years)"
                                   if re.search(r"predominantly (?:lived|resided)", block) else None,
                                   "self_funded_only": True if re.search(r"self-funded \(not sponsored\)", block) else None, **extra}.items() if v},
        evidence={k: v for k, v in {"name": "Global Futures Scholarships 20" + re.search(r"Global Futures Scholarships 20(\d\d)", page_text).group(1),
                                    "amount": line, "deadline": deadline["quote"] if deadline else None}.items() if v},
        review_state="auto_verified",
    )
    return r


def equity_merit(html):
    t = text_of(html)
    s = BeautifulSoup(html, "lxml")
    h1 = s.select_one("h1")
    title = clean(h1.get_text(" ", strip=True)) if h1 else None
    who = re.search(r"be a resident citizen of\s*([^;\n]+)", t)
    countries = names_in(who.group(1)) if who else []
    covers_q = re.search(r"The scholarships cover full tuition fees[^.\n]*", t)
    closed = re.search(r"Scholarship applications are closed[^.\n]*", t)
    places = re.search(r"There are \d+ scholarships[^.\n]*", t)
    must = between(t, r"To apply for a scholarship, you must:\n", ["\nCourses eligible", "\nHow to apply"])
    courses = between(t, r"\nCourses eligible for Equity and Merit Scholarships\n", ["\nHow to apply"]) or ""
    programmes = [c for c in courses.split("\n") if re.match(r"(MSc|MA|LLM|MPH|MRes|MBA)\b", c)]
    timeline = between(t, r"\nApplication timeline for [\d/]+\n", ["\nStay up to date", "\nEquity and Merit programme"])
    if not (title and countries and covers_q):
        return None
    return record(
        SOURCE, "/equity-and-merit", name=title, url=EQUITY, apply_url=EQUITY, source_url=EQUITY,
        sponsor="The University of Manchester", provider_type="university", institution="The University of Manchester",
        provider_country="GB", host_countries=["GB"], levels=["master"], fields=fields_in(courses) or ["any"],
        nationalities=countries, domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
        full_funding=True, covers=["stipend", "travel", "tuition", "visa"], programmes=programmes[:120],
        status="closed" if closed else None, eligibility=cut(must, 2000),
        description=cut(re.search(r"Equity and Merit Scholarships are open to[^\n]*", t).group(0), 600) if re.search(r"Equity and Merit Scholarships are open to[^\n]*", t) else None,
        language="en",
        details={k: v for k, v in {"places": cut(places.group(0), 200) if places else None, "covers": cut(covers_q.group(0), 300),
                                   "timeline": cut("; ".join(timeline.split("\n")), 800) if timeline else None}.items() if v},
        evidence={k: v for k, v in {"name": title, "status": closed.group(0) if closed else None}.items() if v},
        review_state="auto_verified",
    )


def humanitarian(html):
    t = text_of(html)
    s = BeautifulSoup(html, "lxml")
    h1 = s.select_one("h1")
    title = clean(h1.get_text(" ", strip=True)) if h1 else None
    if not title:
        return None
    name = re.sub(r"\s*[-–]\s*20\d\d/\d\d entry$", "", title)
    opens = re.search(rf"Apply for the scholarship\nFrom ({DATE})", t)
    closes = re.search(rf"Scholarship application deadline\n({DATE})", t)
    banned = re.search(r"you[’']re a national of ([^.\n]+?)\.", t)
    risk = re.search(r"you[’']re at serious risk because of war or conflict;\nyou[’']ve had to leave your home country, or move within it, in the last three years because of conflict", t)
    covers_q = between(t, r"the scholarship will cover:\n", ["\nKey dates"])
    places = re.search(r"\n(two|three|four|five|\d+) scholarships\n", t)
    who = between(t, r"You must meet\nall\nof the following criteria to apply:\n", ["\nEnglish language requirements"])
    return record(
        SOURCE, "/humanitarian", name=name, url=HUMANITARIAN, apply_url=HUMANITARIAN, source_url=HUMANITARIAN,
        sponsor="The University of Manchester", provider_type="university", institution="The University of Manchester",
        provider_country="GB", host_countries=["GB"], levels=["bachelor"], fields=["any"], domestic_only=False, intl_eligible=True,
        nationalities_excluded=names_in(banned.group(1)) if banned else [], category="scholarship", application_mode="direct",
        full_funding=True, covers=["housing", "stipend", "tuition", "visa"],
        opens_on=parse_date(opens.group(1)) if opens else None, deadline=parse_date(closes.group(1)) if closes else None,
        eligibility=cut(who, 2000), language="en",
        description="For people forced to flee their homes by armed conflict: tuition fees, living expenses (accommodation and food) and visa costs for a three-year undergraduate degree.",
        details={k: v for k, v in {"restricted_to": "people at serious risk because of war or conflict who have had to leave their home country, or move within it, in the last three years" if risk else None,
                                   "places": f"{places.group(1)} scholarships" if places else None,
                                   "covers": cut(" ".join(covers_q.split("\n")), 300) if covers_q else None,
                                   "excluded_reason": cut(banned.group(0), 300) if banned else None}.items() if v},
        evidence={k: v for k, v in {"name": title, "deadline": closes.group(1) if closes else None, "opens": opens.group(1) if opens else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=2.0)
    records, rejected, awards = [], [], []

    def keep(r, html):
        bad = check(r, html_text(html) or "")
        if bad:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
        else:
            records.append(r)

    hub = f.get(HUB)
    pages = []
    for a in BeautifulSoup(hub, "lxml").select("a[href]"):
        u = urllib.parse.urljoin(HUB, a["href"]).split("#")[0]
        if "/country-specific-information/" in u and u not in pages:
            pages.append(u)
    for u in pages:
        try:
            html = f.get(u)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": urllib.parse.urlsplit(u).path, "name": None, "problems": [str(e)]})
            continue
        page_text, blocks = global_futures(u, html)
        for level, block in blocks:
            countries = domiciled(block)
            if not countries:
                continue
            value = next((m.group(0) for rx in VALUE for m in [rx.search(block)] if m), None)
            same = next((a for a in awards if a["level"] == level and a["value"] == value and set(a["countries"]) & set(countries)), None)
            if same:  # the same award on another country's page (the pages can list its countries differently)
                same["pages"].append(u)
                same["sets"].setdefault(",".join(sorted(countries)), []).append(u)
                same["countries"] += [c for c in countries if c not in same["countries"]]
                continue
            awards.append({"level": level, "value": value, "countries": countries, "block": block, "url": u, "html": html,
                           "page_text": page_text, "pages": [u], "sets": {",".join(sorted(countries)): [u]}})
    for a in awards:
        extra = {"country_pages": a["pages"] if len(a["pages"]) > 1 else None,  # pages that list the countries differently:
                 "countries_differ": [{"countries": k.split(","), "pages": v} for k, v in a["sets"].items()] if len(a["sets"]) > 1 else None}
        keep(gf_record(a["url"], a["level"], a["block"], a["page_text"], sorted(a["countries"]), extra), a["html"])
    for url, build in ((EQUITY, equity_merit), (HUMANITARIAN, humanitarian)):
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": urllib.parse.urlsplit(url).path, "name": None, "problems": [str(e)]})
            continue
        r = build(html)
        if r:
            keep(r, html)
        else:
            rejected.append({"source_ref": urllib.parse.urlsplit(url).path, "name": None, "problems": ["page not in the expected form"]})
    write(SOURCE, META, records, rejected)
    print(f"country pages {len(pages)}, kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

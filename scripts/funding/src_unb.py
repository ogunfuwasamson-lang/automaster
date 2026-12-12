"""The University of New Brunswick's awards, from its academic calendars: the undergraduate calendar's awards table
(about 1,700 awards: scholarships for high school and continuing students, prizes, bursaries and part-time awards, each
with its field and value) and the graduate awards list (about 200, the rows the graduate calendar's page loads from
its own address). Each award has its own page with its number, duration, conditions and donor (or awarding agency),
read for who it is for. robots.txt disallows neither calendar.
Usage: python3 -I src_unb.py
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Fetcher, audience, category_of, check, clean, fields_in, levels_in, money_line, norm_for_match, record, write

SOURCE = "unb"
UG = "https://www.unb.ca/academics/calendar/undergraduate/current/awards/search/"
GRAD = "https://www.unb.ca/academics/calendar/graduate/current/awards/"
META = {"name": "The University of New Brunswick's awards", "url": UG, "publisher": "University of New Brunswick", "source_type": "university",
        "country": "CA", "terms": "robots.txt disallows neither calendar; the undergraduate awards table, the rows the graduate awards page "
                                  "loads, and each award's own page"}
TYPE = {"Scholarships for High School Students": "entrance", "Scholarships for Continuing Students": "in_course",
        "Scholarships for High School and Continuing Students": "entrance_or_in_course", "Continuing Students": "in_course",
        "Entering Students": "entrance", "New Students": "entrance"}
PLACE = r"(?:[A-Z][\w'’.-]*(?:\s+(?:and|of|de|la|du)?\s*[A-Z][\w'’.-]*){0,4})"
# who an award is for, when the conditions say so as a requirement (not a preference): a place (a county, a town, a
# province, one high school), a group, a team, or the families of a company's or a union's members
RESTRICT = re.compile(
    r"(?:self-identif\w+ as|who identify as)[^.;]{0,120}|"
    r"\b(?:Indigenous|First Nations|Aboriginal|M[ée]tis|Inuit|Mi'kmaq|Wolastoqey|Black|African[- ]Canadian|racialized|female|women)\s+"
    r"(?:students?|applicants?|graduate students?|candidates?)\b[^.;]{0,100}|"
    rf"\b(?i:residents?|natives?|graduates?|graduating students?|students?|applicants?|candidates?) (?:of|from|who (?:reside|resides|live|lives) in) "
    rf"(?:the )?(?:Province of |City of |Town of |Village of |County of )?(?!UNB\b|University\b|the University\b){PLACE}"
    rf"(?: County| Parish| Region| area| High School| Secondary School| Regional High School)?[^.;]{{0,80}}|"
    r"\b(?:sons?|daughters?|children|dependants?|dependents?|spouses?|grandchildren|family members?) of (?:a |an )?(?:current |former |deceased )?"
    r"(?:employees?|members?|staff|veterans?|retirees?|firefighters?|police officers?)[^.;]{0,100}|"
    r"\bmembers? of (?:the |a )?(?:UNB |Varsity |REDS |Reds |Seawolves )?[\w ]{0,30}team\b[^.;]{0,80}|\bvarsity athletes?\b[^.;]{0,80}|"
    rf"\bgraduat\w* (?:of|from) (?:the )?{PLACE}(?: Regional)? (?:High School|Secondary School|Collegiate|Academy)\b[^.;]{{0,60}}|"
    r"\b(?:New Brunswick|Nova Scotia|Prince Edward Island|Newfoundland(?: and Labrador)?|Atlantic Canad\w*|Maritime)\s+"
    r"(?:residents?|students?|high school graduates?)\b[^.;]{0,60}|"
    # "a graduate of a New Brunswick high school", "a high school in any of the four Atlantic Provinces"
    r"\bgraduat\w* (?:of|from) (?:a |an |the )?(?:New Brunswick|Nova Scotia|Prince Edward Island|Newfoundland(?: and Labrador)?|Atlantic|Maritime) "
    r"(?i:high|secondary) (?i:schools?)\b[^.;]{0,40}|"
    rf"\bgraduat\w* (?:of|from) (?:a |an |the )?{PLACE} County (?i:high|secondary) (?i:schools?)\b[^.;]{{0,40}}|"
    r"\b(?i:high|secondary) (?i:schools?) in (?:any of )?(?:the )?(?:four )?(?:central |northern |southern |eastern |western |rural )?(?:New Brunswick|Nova Scotia|Prince Edward Island|"
    r"Newfoundland(?: and Labrador)?|Atlantic Provinces|Maritimes?)\b[^.;]{0,40}",
)
# a donor's story in the conditions ("..., a graduate of Trinity College, Dublin, was an eminent engineer") isn't a rule
BIOGRAPHY = re.compile(r"\b(was|were|had been|born|died|passed away|served|worked|retired|graduated in)\b", re.I)
AUTOMATIC = re.compile(r"no application (?:is )?(?:required|necessary)|automatically considered|will be considered automatically", re.I)
APPLY = re.compile(r"\b(?:must apply|apply (?:by|to|through|online)|application (?:form|deadline|must)|applications? (?:are|is|should be) (?:due|submitted|made)|"
                   r"submit (?:an? )?(?:application|letter|essay)|letter of application)\b", re.I)


def biography(text, start, end):
    """whether the sentence holding a match tells the donor's story (past tense) rather than setting a rule."""
    a = text.rfind(". ", 0, start)
    b = text.find(". ", end)
    return bool(BIOGRAPHY.search(text[a + 1 if a >= 0 else 0:b if b >= 0 else len(text)]))


def preferred(text, start):
    """whether the sentence holding a match, or the one before it, only gives the group preference."""
    before = text[:start]
    one = before.rfind(". ")
    two = before.rfind(". ", 0, one) if one > 0 else -1
    return bool(re.search(r"prefer|priority|first consideration", text[two + 1 if two >= 0 else 0:start], re.I))


def page(html):
    """(name, {label: value}, {section: text}, page text) from an award's own page."""
    s = BeautifulSoup(html, "lxml")
    field = next((b for b in s.find_all("strong") if b.get_text(strip=True) == "Field"), None)
    # the award's own heading: the content column's (the site's search box has an <h1> of its own, and a prize's page
    # may have no "Field" line to start from)
    heads = s.find_all("h1")
    h1 = s.select_one("div.col-lg-10 h1") or s.select_one("#mcontent h1") or (field.find_previous("h1") if field else None) \
        or (heads[-1] if heads else None)
    name = clean(h1.get_text(" ", strip=True)) if h1 else None
    facts = {}
    if field:
        for b in field.parent.find_all("strong"):
            v = b.next_sibling
            v = v if isinstance(v, str) else (v.get_text(" ", strip=True) if v else "")
            facts[b.get_text(strip=True)] = clean(re.sub(r"^\s*:\s*", "", v or "")) or ""
    parts = {}
    for h2 in (h1.find_all_next("h2") if h1 else []):
        title = clean(h2.get_text(" ", strip=True))
        if title not in ("Conditions", "Donor", "Donors", "Awarding Agency"):
            continue
        bits = []
        for sib in h2.next_siblings:
            if getattr(sib, "name", None) in ("h1", "h2") or (getattr(sib, "get", None) and "linkbuttn" in (sib.get("class") or [])):
                break
            bits.append(sib if isinstance(sib, str) else sib.get_text(" ", strip=True))
        parts[title] = clean(" ".join(bits)) or ""
    main = h1.find_parent(["section", "div"]) if h1 else s
    return name, facts, parts, clean(main.get_text(" ", strip=True)) if main else ""


def build(kind, ref, url, list_name, list_type, list_field, list_value, html):
    page_name, facts, parts, text = page(html)
    # the award's own page names it (the table sometimes differs: "OCNI" for "OCI"); the table's name if the page has none
    own = page_name if page_name and not re.match(r"(?i)^search unb$", page_name) else None
    name = re.sub(r"\s+", " ", own or list_name or "").strip() or None
    if not name:
        return None
    terms = parts.get("Conditions", "")
    field = (facts.get("Field") or list_field or "").rstrip(".")
    value = (facts.get("Value") or list_value or "").rstrip(".").strip()
    types = [t.strip() for t in (facts.get("Type(s)") or list_type or "").split(",") if t.strip()]
    places = re.match(r"(\d+)", facts.get("Number", ""))
    duration = (facts.get("Duration") or "").rstrip(".") or None
    line, lo, hi, cur = money_line(value, "CAD", dollar="CAD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    if not (lo or hi):  # no "Value" line: an amount the conditions state ("An annual prize of $2,400 to be awarded ...")
        m = re.search(r"\b(?:prize|award|scholarship|bursary|fellowship|grant)s? of (?:up to )?(\$\s?\d[\d,]*(?:\.\d\d)?)", terms, re.I)
        if m:
            value = m.group(1)
            line, lo, hi, cur = money_line(value, "CAD", dollar="CAD")
    domestic, intl = audience(terms, "CA")
    who = next((m for m in RESTRICT.finditer(terms) if not preferred(terms, m.start()) and not biography(terms, m.start(), m.end())), None)
    if kind == "grad":
        levels = sorted(set(levels_in(f"{name} {terms} {field}")) & {"master", "phd"}) or ["master", "phd"]
    else:
        levels = ["bachelor"]
    t = (list_type or "").strip()
    category = ("bursary" if t == "Bursaries" or re.search(r"\bbursar", name, re.I) else "prize" if t == "Prizes" else category_of(name))
    automatic = bool(AUTOMATIC.search(terms)) or (t == "Prizes" and not APPLY.search(terms))
    stage = next((TYPE[x] for x in types + [t] if x in TYPE), None)
    campus = sorted({c for c in ("Fredericton", "Saint John") if re.search(rf"\b{c} campus\b", terms)})
    donor = parts.get("Donor") or parts.get("Donors")
    return record(
        SOURCE, ref, name=name, url=url, apply_url=url, source_url=UG if kind == "ug" else GRAD, sponsor="University of New Brunswick",
        provider_type="university", institution="University of New Brunswick", provider_country="CA", host_countries=["CA"], levels=levels,
        fields=fields_in(f"{name} {field} {terms}") if field and not re.match(r"(?i)^(unrestricted|any)$", field) else (fields_in(name) or ["any"]),
        domestic_only=domestic, intl_eligible=intl, category=category, application_mode="automatic" if automatic else "via_university",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None,
        eligibility=terms[:2000] or None, description=terms[:600] or None, language="en",
        details={k: v for k, v in {"stage": stage, "award_type": t or None, "field": field or None, "places": int(places.group(1)) if places else None,
                                   "duration": duration, "renewable": True if duration and re.search(r"renewable|\d+ years", duration, re.I) else None,
                                   "campus": campus or None, "donor": donor or None, "awarding_agency": parts.get("Awarding Agency") or None,
                                   "restricted_to": clean(who.group(0))[:300] if who else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": value if (lo or hi) else None}.items() if v},
        review_state="auto_verified",
    ), text


def ug_rows(html):
    s = BeautifulSoup(html, "lxml")
    for tr in s.select("table#awardsTable tbody tr"):
        tds = tr.select("td")
        a = tds[0].select_one("a[href]") if tds else None
        if not a or len(tds) < 4:
            continue
        yield (a["href"], clean(a.get_text(" ", strip=True)), *(clean(td.get_text(" ", strip=True)) or "" for td in tds[1:4]))


def grad_rows(html):
    s = BeautifulSoup(f"<table><tbody>{html}</tbody></table>", "lxml")
    for tr in s.select("tr"):
        tds = tr.select("td")
        a = tds[0].select_one("a[href]") if tds else None
        m = re.search(r"id=(\d+)", a["href"]) if a else None
        if not m or len(tds) < 4:
            continue
        yield (m.group(1), clean(a.get_text(" ", strip=True)), *(clean(td.get_text(" ", strip=True)) or "" for td in tds[1:4]))


def main():
    f = Fetcher(delay=1.5)
    records, rejected, seen = [], [], set()
    work = []
    for href, name, typ, field, value in ug_rows(f.get(UG)):
        if href in seen:
            continue
        seen.add(href)
        work.append(("ug", "/ug/" + href.rsplit(".", 1)[0], UG + urllib.parse.quote(href), name, typ, field, value))  # one address has a space
    for gid, name, typ, field, value in grad_rows(f.get(GRAD + "_resources/php/load_awards.php")):
        if gid in seen:
            continue
        seen.add(gid)
        work.append(("grad", f"/grad/{gid}", f"{GRAD}details/?id={gid}", name, typ, field, value))
    print(f"to read: {len(work)}", flush=True)
    for i, (kind, ref, url, name, typ, field, value) in enumerate(work, 1):
        try:
            html = f.get(url)
        except Exception as e:  # a missing award page: the row alone isn't enough to check it, so it's left out
            rejected.append({"source_ref": ref, "name": name, "problems": [f"page: {e}"]})
            continue
        try:
            built = build(kind, ref, url, name, typ, field, value, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": name, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not built:
            rejected.append({"source_ref": ref, "name": name, "problems": ["no name"]})
            continue
        r, text = built
        flat = norm_for_match(text).replace(" ", "")
        bad = check(r) + [f"evidence {k}" for k, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat]
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 200 == 0:
            print(f"read {i}/{len(work)} (fetched {f.fetched})", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

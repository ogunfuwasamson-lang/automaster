"""Campus France's scholarship catalogue, CampusBourses (campusbourses.campusfrance.org): every programme for studying or
researching in France, from the open data service its own pages read (bourses-api.campusfrance.org), in English. The
catalogue's lists (levels, subjects, nationalities, funders, award types) are mapped exactly; amount, duration, dates
and documents come from the programme's own text, and every quoted fact is checked against it. Neither host has a
robots.txt (404), so nothing is disallowed.
Usage: python3 -I src_campusfrance.py [max_programmes]
"""
import json
import os
from datetime import timedelta
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Fetcher, HTTPError, audience, category_of, check, clean, html_text, money_line, parse_date, parse_money,
                    period_in, record,
                    requirements_in, write)

SOURCE = "campusfrance"
API = "https://bourses-api.campusfrance.org/"
SITE = "https://campusbourses.campusfrance.org/"
META = {"name": "CampusBourses (Campus France scholarship catalogue)", "url": SITE, "publisher": "Campus France (French national agency)",
        "source_type": "api", "country": "FR", "terms": "no robots.txt on either host (404): nothing disallowed; the public catalogue's own data service"}

LEVEL = {"1": "bachelor", "2": "master", "3": "phd", "4": "postdoc"}
DOMAIN = {10000: ["agriculture"], 20000: ["engineering"], 30000: ["arts_humanities"], 40000: ["natural_sciences"], 50000: ["natural_sciences"],
          60000: ["social_sciences"], 70000: ["business_law"], 80000: ["natural_sciences"], 90000: ["ict"], 100000: ["arts_humanities"],
          110000: ["business_law"], 120000: ["natural_sciences"], 130000: ["natural_sciences"], 140000: ["health"], 150000: ["education"],
          160000: ["engineering"], 170000: ["social_sciences"], 180000: ["arts_humanities", "social_sciences"], 190000: ["services"],
          200000: ["services"], 210000: ["services"]}
TYPE = {"1": "study", "2": "research", "3": "internship", "4": "travel", "5": "partial_tuition_waiver", "6": "partial_fee_waiver"}
FUNDER = {"1": ("French government", "government"), "2": ("Foreign governments", "government"), "3": ("Foreign organisations", "other"),
          "4": ("European Union", "multilateral"), "5": ("International and bilateral organisations", "multilateral"),
          "7": ("Higher education institutions", "university"), "8": ("Research bodies", "other"), "9": ("Regions and cities", "government"),
          "10": ("Enterprises, banks and private bodies", "company"), "11": ("Foundations and associations", "foundation")}
WORLD_SHARE = 0.8
FRENCH = re.compile(r"\b(les|des|est|pour|une|dans|avec|sont|aux|du|au|leur|être)\b", re.I)


def ids(v):
    return [x.strip() for x in str(v or "").split(",") if x.strip()]


def country_table(f):
    """the catalogue's country ids and ISO codes, from its own app code (the list its search form uses)."""
    js = f.get(SITE)
    app = re.search(r'src="(js/ilangular\.[0-9a-f]+\.js)"', js)
    code = f.get(SITE + app.group(1)) if app else ""
    table = {}
    for m in re.finditer(r'\{id:"?(\d+)"?,iso:"([a-zA-Z]{2})"\}', code):
        table[m.group(1)] = m.group(2).upper()
    for m in re.finditer(r'\{id:(\d+),fr:"[^"]*",en:"[^"]*",es:"[^"]*",continent_id:\d+,continent:"[^"]*",iso:"([A-Z]{2})"\}', code):
        table.setdefault(m.group(1), m.group(2))
    return table


def lines(html):
    """an HTML field's text as lines (one per block), and its plain text."""
    if not html:
        return [], None
    t = re.sub(r"(?i)<\s*(br|/div|/p|/li|li)[^>]*>", "\n", html)
    ls = [clean(html_text(x) or "") for x in t.split("\n")]
    ls = [x for x in ls if x]
    return ls, clean("\n".join(ls))


def convert(g, countries):
    pid = str(g["bourseId"])
    T = {k: lines(g.get(k)) for k in ("description", "montant", "duree", "age", "countryNote", "domainNote", "levelNote", "maitriseLangue",
                                       "conditionsSupplementaires", "inscription", "pieces", "dates", "selection", "contact")}
    text = lambda k: T[k][1]
    name = clean(g.get("title"))
    types = ids(g.get("typeListId"))
    funders = ids(g.get("fundingByListId"))
    levels = sorted({LEVEL[x] for x in ids(g.get("levelListId")) if x in LEVEL})
    doms = [int(float(x)) for x in ids(g.get("domainListId"))]
    fields = ["any"] if len(set(doms)) >= len(DOMAIN) else sorted({f for d in doms for f in DOMAIN.get(d, [])})
    listed = {countries[c] for c in ids(g.get("countryListId")) if c in countries}
    everyone = set(countries.values()) - {"FR"}
    nationalities, excluded = [], []
    if listed and len(listed) >= WORLD_SHARE * len(everyone):
        excluded = sorted(everyone - listed)
    else:
        nationalities = sorted(listed)

    # a bare "$" is the dollar of the one country a programme is for (a Canadian programme pays in CAD); otherwise unknown
    dollar = {"US": "USD", "CA": "CAD", "AU": "AUD", "NZ": "NZD", "SG": "SGD", "HK": "HKD"}.get(next(iter(listed)) if len(listed) == 1 else "")
    amount_line, lo, hi, cur = money_line("\n".join(T["montant"][0]), "EUR", dollar)
    if lo is not None and cur is None:
        lo = hi = None
    money = text("montant") or ""
    covers = sorted({k for k, rx in {"tuition": r"tuition|registration fee|enrol?ment fee|frais d.inscription|free registration",
                                     "stipend": r"monthly|per month|a month|allowance|stipend|allocation",
                                     "travel": r"travel|air ?fare|plane ticket|flight|voyage", "insurance": r"insurance|social (cover|security)|health cover",
                                     "housing": r"housing|accommodation|logement", "language_course": r"language course|french course"}.items()
                     if re.search(rx, money, re.I)})
    dur = text("duree") or ""
    m = re.search(r"(\d{1,2})\s*(?:months|mois)", dur, re.I) or re.search(r"(\d{1,2})\s*(?:years|ans|an)\b", dur, re.I)
    months = (int(m.group(1)) * (12 if re.search(r"years|ans|an\b", m.group(0), re.I) else 1)) if m else None
    # the catalogue shows dateEnd as "Apply before" (its own label, i18n cview.DATECANDIDATURE): the application deadline
    deadlines = []
    end = g.get("dateEnd") if re.fullmatch(r"20\d{2}-\d{2}-\d{2}", g.get("dateEnd") or "") else None
    if end:
        deadlines.append({"date": end, "label": f"Apply before: {end}"})
    for line in T["dates"][0]:
        d = parse_date(line)
        if d and d != end:
            deadlines.append({"date": d, "label": line[:160]})
    elig_parts = [("Level", text("levelNote")), ("Nationality", text("countryNote")), ("Subjects", text("domainNote")), ("Age", text("age")),
                  ("Language", text("maitriseLangue")), ("Other conditions", text("conditionsSupplementaires"))]
    eligibility = clean("\n".join(f"{k}: {v}" for k, v in elig_parts if v))
    req = requirements_in("\n".join(v for _, v in elig_parts if v))
    m = re.search(r"\b(\d{2})\s*(?:years old|ans)\b", text("age") or "", re.I)
    if m and "age_max" not in req and re.search(r"under|less than|maximum|not exceed|moins de|max", text("age") or "", re.I):
        req["age_max"] = int(m.group(1))
    links = [{"name": clean(g.get(f"web{i}")), "url": g.get(f"url{i}")} for i in (1, 2, 3) if (g.get(f"url{i}") or "").startswith("http")]
    m = re.search(r"https?://[^\s<>\"']+", g.get("inscriptionUrl") or "")
    apply_url = m.group(0).rstrip(".,;)") if m else None
    first_funder = FUNDER.get(funders[0]) if funders else None
    sponsor = (links[0]["name"] if links and links[0]["name"] else None) or (first_funder[0] if first_funder else None)
    if "5" in types:
        category = "tuition_discount"
    elif "6" in types:
        category = "fee_waiver"
    elif types == ["2"]:
        category = "research_grant"
    elif types == ["4"]:
        category = "travel_grant"
    elif types == ["3"]:
        category = "grant"
    else:
        category = category_of(name)
        if "1" in types and category in ("grant", "research_grant", "travel_grant"):
            category = "scholarship"  # "bourse d'études", which the English catalogue often calls a grant
    body = " ".join(x for x in [text("description"), money, eligibility] if x)
    said_dom, _ = audience(eligibility or "", "FR")  # "french citizens ... or foreign nationals living in France": residents only
    language = "fr" if len(FRENCH.findall(body)) > max(8, len(body.split()) // 25) else "en"
    page_text = "\n".join(x for x in [name, g.get("synthese"), f"Apply before: {end}" if end else None] + [T[k][1] for k in T] if x)
    evidence = {k: v for k, v in {"name": name, "amount": amount_line, "eligibility": next((v[:300] for _, v in elig_parts if v), None),
                                  "deadline": f"Apply before: {end}" if end else (deadlines[0]["label"] if deadlines else None)}.items() if v}
    return record(
        SOURCE, pid,
        name=name,
        url=f"{SITE}#/program/{pid}?lang=en",
        apply_url=apply_url,
        source_url=f"{API}sgetgrant/{pid}/en",
        sponsor=sponsor,
        provider_type=first_funder[1] if first_funder else "other",
        provider_country="FR" if set(funders) & {"1", "9"} else None,
        host_countries=["FR"],
        levels=levels,
        fields=fields,
        nationalities=nationalities,
        nationalities_excluded=excluded,
        domestic_only=bool(said_dom),
        intl_eligible=not said_dom,
        category=category,
        amount_min=lo,
        amount_max=hi,
        currency=cur,
        amount_period=period_in(amount_line) if amount_line else None,
        amount_note=money[:1000] or None,
        covers=covers,
        full_funding=bool({"tuition", "stipend"} <= set(covers) and ("travel" in covers or "insurance" in covers)) or None,
        duration_months=months,
        deadline=end if end and (end >= TODAY.isoformat() or not any(d["date"] >= TODAY.isoformat() for d in deadlines)) else None,
        deadlines=deadlines,
        application_mode="direct",
        requirements=req,
        documents=[x for x in T["pieces"][0] if 3 < len(x) < 200 and not re.search(r"https?://|www\.|^(kindly|please|see|check|for more)\b", x, re.I)][:25],
        description=text("description") or clean(g.get("synthese")),
        eligibility=eligibility,
        contact_emails=sorted({e.rstrip(".") for e in EMAIL.findall(" ".join(x for x in [text("contact"), text("inscription")] if x))}),
        language=language,
        details={"award_types": [TYPE.get(t, t) for t in types], "funders": [FUNDER[x][0] for x in funders if x in FUNDER],
                 "how_to_apply": (text("inscription") or "")[:1500] or None, "selection": (text("selection") or "")[:1000] or None,
                 "dates_text": (text("dates") or "")[:800] or None, "duration_text": dur[:500] or None, "links": links,
                 "listing_ends": g.get("dateEnd") or None, "updated_at": g.get("updatedAt") or None, "translated": bool(g.get("fullLang"))},
        evidence=evidence,
        # a programme whose last call closed over a year ago may be out of date: listed, but a person (or the recheck) looks first
        review_state="needs_review" if end and end < (TODAY - timedelta(days=365)).isoformat() else "auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    countries = country_table(f)
    listing = json.loads(f.get(API + "sgetgrants/en"))
    progs = listing["programs"][:limit] if limit else listing["programs"]
    records, rejected = [], []
    for i, p in enumerate(progs, 1):
        try:
            g = json.loads(f.get(f"{API}sgetgrant/{p['bourseId']}/en"))
        except (HTTPError, ValueError) as e:
            rejected.append({"source_ref": str(p["bourseId"]), "name": p.get("title"), "problems": [str(e)[:200]]})
            continue
        if not g.get("title"):
            rejected.append({"source_ref": str(p["bourseId"]), "name": p.get("title"), "problems": ["empty record"]})
            continue
        r, page_text = convert(g, countries)
        bad = check(r, page_text)
        (rejected if bad else records).append(r if not bad else {"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
        if i % 50 == 0:
            print(f"{i}/{len(progs)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"listed {listing.get('count')}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

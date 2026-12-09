"""The University of Edinburgh's own funding pages for international students (registryservices.ed.ac.uk/student-funding):
the awards listed by region, by college, for doctoral study, for online learning and for undergraduates. Each award has
its own page with sections (Awards, Eligibility, Criteria, Applying); the value, who may apply, the countries named in
its eligibility and the next deadline are read from them. Pages about outside schemes (Chevening, Commonwealth, GREAT)
are left to those sources. robots.txt (Drupal's standard file) disallows only the search. One award (Surgery Online) is for
nationals of low- and lower-middle-income countries and tells applicants to check the World Bank's yearly listing, so its
countries come from the World Bank's own country API (api.worldbank.org, no robots.txt).
Usage: python3 -I src_edinburgh.py [max_pages]
"""
import json
import os
import re
import sys
import urllib.parse
from collections import deque

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COUNTRIES, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, html_text, levels_in,
                    money_line, norm_for_match, parse_date, record, sections, write)

SOURCE = "edinburgh"
BASE = "https://registryservices.ed.ac.uk"
META = {"name": "The University of Edinburgh's funding for international students", "url": f"{BASE}/student-funding/postgraduate/international",
        "publisher": "The University of Edinburgh", "source_type": "university", "country": "GB",
        "terms": "robots.txt (Drupal standard) disallows only the search; pages reached from the funding hubs"}
SEEDS = ["/student-funding/postgraduate/international", "/student-funding/postgraduate/international/region", "/student-funding/undergraduate/international",
         "/student-funding/postgraduate/international/humanities", "/student-funding/postgraduate/international/medicine-vet-medicine",
         "/student-funding/postgraduate/international/science-engineering", "/student-funding/postgraduate/international/doctoral-college",
         "/student-funding/postgraduate/e-learning"]
FOLLOW = re.compile(r"^/student-funding/(postgraduate/(international|e-learning|the-mastercard)|undergraduate/international)")
WB_API = "https://api.worldbank.org/v2/country?format=json&per_page=400"
INCOME = re.compile(r"[^.\n]{0,80}\blow-income or (?:a )?lower-middle-income countr[^.\n]{0,80}", re.I)
CLOSED = re.compile(r"[^.\n]{0,60}(?:has now passed|(?:are|is) now closed|has now closed)[^.\n]{0,40}", re.I)
ASYLUM = re.compile(r"\bfees? status[^.\n]{0,120}\(Asylum Seeker\)", re.I)
COVERS = {"tuition": r"tuition", "stipend": r"stipend|living (?:costs|allowance)|maintenance", "travel": r"flights?|airfare|travel",
          "visa": r"\bvisa", "insurance": r"insurance", "housing": r"accommodation"}
SKIP = re.compile(r"/other-funding|/international-student-loans|/financial-support|/current-students|/region/[a-z-]+/(chevening|commonwealth|great)\b|mastercard", re.I)
DATE = r"\d{1,2}(?:st|nd|rd|th)? (?:January|February|March|April|May|June|July|August|September|October|November|December),? 20\d{2}|" \
       r"(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(?:st|nd|rd|th)?,? 20\d{2}"
WHO = re.compile(r"\b(citizens?|nationals?|nationality|domiciled|resident|residents|from|countr(?:y|ies))\b", re.I)


def cut(s, n):
    s = clean(s or "")
    return s[:n] if s else None


def norm(url):
    p = urllib.parse.urlsplit(url)
    host = p.netloc.replace("www.ed.ac.uk", "registryservices.ed.ac.uk")
    return f"https://{host}{p.path.rstrip('/')}" if host.endswith("registryservices.ed.ac.uk") else None


def countries_in(text):
    """the countries an eligibility section says applicants must come from, the UK left out. Only sentences about who
    may apply count; a country's name anywhere in them, its demonym only before "citizens", "nationals", "students" and
    the like ("Tanzanian citizens", not "MSc by Research in French")."""
    out = set()
    sentences, listing = [], False
    for line in (text or "").split("\n"):
        # a list introduced by "... the following countries:" has one country a line: those lines belong to it
        if listing and len(line) <= 60 and ":" not in line:
            sentences.append(f"from {line}")
            continue
        listing = bool(WHO.search(line) and (line.rstrip().endswith(":") or re.search(r"listed below|following (?:countries|list)|eligible countries", line, re.I)))
        if listing and not line.rstrip().endswith(":"):
            sentences.append(line)
            continue
        sentences += re.split(r"(?<=[.;:])\s+", line)
    for sentence in sentences:
        if not WHO.search(sentence):
            continue
        t = f" {norm_for_match(sentence)} "
        if re.search(r"\b(US|USA|U\.S\.)\s+(citizens?|nationals?)\b", sentence):
            out.add("US")
        for code, c in COUNTRIES.items():
            if any(len(norm_for_match(n)) > 3 and f" {norm_for_match(n)} " in t for n in c["names"]):
                out.add(code)
            d = c.get("demonym")
            if d and re.search(rf"\b{re.escape(d)}\s+(citizens?|nationals?|students?|applicants?|origin|passport|graduates?|residents?)\b", sentence, re.I):
                out.add(code)
    if "KP" in out and not re.search(r"south korea|republic of korea", text or "", re.I):
        out.discard("KR")  # "North Korea" isn't the Republic of Korea
    return sorted(out - {"GB"})


# an award for one church's or organisation's members: never offered to others (as in the other collectors)
MEMBERS = re.compile(r"(?:must be affiliated with|must be (?:a )?members? of|must be (?:an )?employees? of)[^.\n]{0,160}", re.I)


def low_income(f):
    """ISO codes the World Bank currently classes as low or lower-middle income (aggregates such as "Africa Eastern and
    Southern" have region NA and are left out)."""
    rows = json.loads(f.get(WB_API))[1]
    return sorted({c["iso2Code"] for c in rows if c["incomeLevel"]["id"] in ("LIC", "LMC") and c["region"]["id"] != "NA"
                   and c["iso2Code"] in COUNTRIES})


def parse(url, html, income=()):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    h1 = main.select_one("h1") or s.select_one("h1")
    name = clean(h1.get_text(" ", strip=True)) if h1 else None
    heads = [clean(h.get_text(" ", strip=True)).lower() for h in main.select("h2")]
    if not name or "eligibility" not in heads:
        return None
    parts = {}
    lead = []
    for head, text in sections(main, levels=("h2",)):
        if head is None:
            lead.append(text or "")
        else:
            parts.setdefault(head.lower(), text or "")
    intro = clean(" ".join(lead).replace(name, "", 1)) if lead else None
    awards = parts.get("awards") or parts.get("award") or parts.get("value") or parts.get("award value") or ""
    elig = parts.get("eligibility") or ""
    applying = " ".join(v for k, v in parts.items() if re.search(r"apply|deadline|application", k))
    line, lo, hi, cur = money_line(awards, "GBP", dollar=None)
    best = None
    for m in re.finditer(DATE, applying):
        d = parse_date(m.group(0).replace(",", ""))
        if d and d >= TODAY.isoformat() and (best is None or d < best[0]):
            best = (d, m.group(0))
    level_text = f"{name} {intro or ''} {elig}"
    if "/undergraduate/" in url:
        levels = ["bachelor"]
    else:  # the award's own name first ("... Masters Scholarship", "... PhD Scholarship"), then who it is for, then the page
        first = re.split(r"(?<=[.:])\s|\n", elig.strip(), maxsplit=1)[0] if elig else ""
        pg = {"master", "phd", "postdoc"}
        lv = lambda s: sorted(set(levels_in(re.sub(r"\bmasters? (?:by|of) research\b", "Masters", s, flags=re.I))) & pg)  # a master's
        levels = lv(name) or lv(first) or lv(level_text) or (["phd"] if "doctoral" in url else [])
    named = countries_in(elig) if WHO.search(elig) else []
    income_rule = INCOME.search(elig)
    if income_rule and not named and income:
        named = list(income)
    members = MEMBERS.search(elig) or ASYLUM.search(elig)
    closed = CLOSED.search(applying) if not best else None
    covers = sorted(k for k, rx in COVERS.items() if re.search(rx, awards, re.I))
    domestic, intl = audience(elig, "GB")
    if domestic is None and intl is None:
        domestic, intl = False, True  # listed among the awards for international students
    full = bool(re.search(r"tuition fees?", awards, re.I) and re.search(r"stipend|living|maintenance", awards, re.I))
    r = record(
        SOURCE, urllib.parse.urlsplit(url).path,
        name=name, url=url, apply_url=url, source_url=url, sponsor="The University of Edinburgh", provider_type="university",
        institution="The University of Edinburgh", provider_country="GB", host_countries=["GB"], levels=levels,
        fields=fields_in(level_text), nationalities=named, domestic_only=domestic, intl_eligible=intl,
        category=category_of(name), application_mode="direct", full_funding=True if full else None, covers=covers,
        status="closed" if closed else None,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=line,
        deadline=best[0] if best else None, eligibility=cut(elig, 2000),
        description=cut(intro, 1200), language="en",
        details={k: v for k, v in {"awards": cut(awards, 1500), "applying": cut(applying, 1500), "criteria": cut(parts.get("criteria"), 1000),
                                   "restricted_to": cut(members.group(0).strip(), 300) if members else None,
                                   "nationality_rule": cut(income_rule.group(0).strip(), 300) if income_rule else None,
                                   "country_list_from": f"World Bank income groups (low and lower-middle income), {WB_API}, {TODAY.isoformat()}"
                                   if income_rule and named == list(income) and income else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": line, "deadline": best[1] if best else None,
                                    "status": closed.group(0).strip() if closed else None}.items() if v},
        review_state="auto_verified",
    )
    return r


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else 600
    f = Fetcher(delay=1.5)
    try:
        income = low_income(f)
    except (HTTPError, Blocked, ValueError, KeyError, IndexError) as e:  # then that award keeps no country list
        print("World Bank income groups not read:", e)
        income = []
    queue, seen = deque(BASE + s for s in SEEDS), set()
    records, rejected = [], []
    while queue and len(seen) < limit:
        url = queue.popleft()
        if url in seen:
            continue
        seen.add(url)
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": urllib.parse.urlsplit(url).path, "name": None, "problems": [str(e)]})
            continue
        s = BeautifulSoup(html, "lxml")
        for a in (s.select_one("main") or s).select("a[href]"):
            nxt = norm(urllib.parse.urljoin(url, a["href"]))
            if nxt and nxt not in seen and FOLLOW.match(urllib.parse.urlsplit(nxt).path) and not SKIP.search(nxt):
                queue.append(nxt)
        r = parse(url, html, income)
        if r and any(x["name"] == r["name"] for x in records):  # the same award listed under two hubs
            continue
        if r:
            bad = check(r, html_text(html) or "")
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"pages {len(seen)}, kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

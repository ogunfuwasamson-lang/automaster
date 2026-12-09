"""UK universities' own scholarship lists (one parser per university; add more as they're checked): each award's name,
value, who can apply by fee status (UK, international) and status, from the university's own search pages. The search
service's redirect links are never followed: each award's own address is taken from them.
Usage: python3 -I src_ukuniversities.py
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, category_of, check, clean, html_text, iso, money_line, parse_date, record, write

SOURCE = "ukuniversities"
META = {"name": "UK universities' own scholarship lists", "url": "https://www.leeds.ac.uk/scholarships", "publisher": "each university",
        "source_type": "university", "country": "GB", "terms": "each university's robots.txt obeyed; their own scholarship search pages"}


def leeds(f):
    base = "https://www.leeds.ac.uk/scholarships"
    first = f.get(base)
    pages = max([int(x) for x in re.findall(r"page=(\d+)", first)] or [1])
    out = []
    for n in range(1, pages + 1):
        url = base if n == 1 else f"{base}?query=&page={n}"
        html = first if n == 1 else f.get(url)
        s = BeautifulSoup(html, "lxml")
        text = clean(s.get_text(" ", strip=True)) or ""
        for card in (s.select_one("main") or s).select("article"):
            a = card.select_one("a[href]")
            if not a:
                continue
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(a["href"]).query)
            link = (q.get("url") or [a["href"]])[0]
            parts = [clean(x) for x in card.get_text("|", strip=True).split("|") if clean(x)]
            facts = {parts[i].lower(): parts[i + 1] for i in range(1, len(parts) - 1) if parts[i].lower() in ("award value", "fee status", "status")}
            out.append(("The University of Leeds", parts[0], link, facts, text, url))
    return out


SHEFFIELD = "https://www.sheffield.ac.uk"
SHEFFIELD_LISTS = [f"{SHEFFIELD}/international/fees-and-funding/scholarships/postgraduate", f"{SHEFFIELD}/international/fees-and-funding/scholarships/undergraduate"]
NAMES = {"South Korea": "KR", "Türkiye": "TR", "USA": "US", "Taiwan": "TW", "Vietnam": "VN", "mainland China": "CN", "Gaza": "PS"}
# an award only for students of one school network or pathway provider (GEMS, SABIS, NCUK, ...): never offered to others
ONLY_FROM = re.compile(r"(?:currently studying at|joining the University (?:in [A-Z][a-z]+ 20\d{2} )?(?:from|and)|must be (?:a )?(?:student|studying) (?:at|with)|completed? (?:an? )?)"
                       r"\s*(?:a |an |the )?(?:[A-Z][\w&'-]* ){0,4}(?:School|College|Academy|institution|Centre|Center|Foundation Year|programme)s?\b[^.]{0,80}")


def sheffield(f):
    """the international scholarships Sheffield lists by level, each read from its own page: the value, whether it's
    automatic, the countries it's for, and the date an offer must be accepted by."""
    out, seen = [], set()
    for page in SHEFFIELD_LISTS:
        level = "master" if "postgraduate" in page else "bachelor"
        s = BeautifulSoup(f.get(page), "lxml")
        for a in (s.select_one("main") or s).select("a[href]"):
            name = clean(a.get_text(" ", strip=True))
            href = urllib.parse.urljoin(page, a["href"]).replace("://sheffield.ac.uk", "://www.sheffield.ac.uk")
            if not name or href in seen or not re.search(r"scholarship|sports|esps", f"{name} {href}", re.I) or re.search(r"/phd/|external|winners", href):
                continue
            if href.rstrip("/") in [x.rstrip("/") for x in SHEFFIELD_LISTS] or href.rstrip("/").endswith("/scholarships"):
                continue
            seen.add(href)
            try:
                html = f.get(href)
            except (HTTPError, Blocked):
                continue
            text = html_text(html, sep="\n") or ""
            lines = [x for x in text.split("\n") if x.strip()]
            main = BeautifulSoup(html, "lxml").select_one("main")
            lead = clean(main.select_one("p").get_text(" ", strip=True)) if main and main.select_one("p") else None
            flat = re.sub(r"\s+", " ", text)
            only = ONLY_FROM.search(flat)
            national = re.search(r"national of (?:and currently residing in )?([A-Z][a-z]+)", flat)
            after = lambda label: lines[lines.index(label) + 1] if label in lines and lines.index(label) + 1 < len(lines) else None
            regions = re.search(r"from the following countries/regions: ([^.]+?)\.", text.replace("\n", " "))
            names = [x.strip() for x in re.split(r",| and ", regions.group(1)) if x.strip()] if regions else []
            accept = re.search(r"accept your offer from the University before [^.]*?on [A-Z][a-z]+day (\d{1,2} [A-Z][a-z]+ 20\d{2})", text.replace("\n", " "))
            value = after("Value:") or (lead if lead and "£" in lead else None)
            nat = sorted({NAMES.get(n) or iso(n) for n in names if NAMES.get(n) or iso(n)})
            if not nat and national and (NAMES.get(national.group(1)) or iso(national.group(1))):
                nat = [NAMES.get(national.group(1)) or iso(national.group(1))]
            facts = {"award value": value, "allocation": after("Allocation:"), "fee status": "international", "lead": lead,
                     "restricted_to": only.group(0) if only else None,
                     "levels": [level], "nationalities": nat,
                     "deadline": parse_date(accept.group(1)) if accept else None, "deadline_text": accept.group(0) if accept else None,
                     "countries_text": regions.group(0) if regions else None}
            out.append(("The University of Sheffield", name, href, facts, text.replace("\n", " "), href))
    return out


BRISTOL = "https://www.bristol.ac.uk/international/fees-finance/scholarships/"
BRISTOL_TB = "https://www.bristol.ac.uk/students/support/finances/scholarships/think-big-scholarships/"


def bristol(f):
    """Think Big, Bristol's flagship scheme for international students: its undergraduate and postgraduate awards, as the
    scholarships page values them, and the deadline on the scheme's own page. Bristol's other awards are in a search
    that only works with JavaScript, and Think Big's eligible courses are in an Airtable list."""
    main_text = re.sub(r"\s+", " ", html_text(f.get(BRISTOL)) or "")
    tb_text = re.sub(r"\s+", " ", html_text(f.get(BRISTOL_TB)) or "")
    deadline = re.search(r"The application deadline is (\d{1,2} [A-Z][a-z]+ 20\d{2}) at [^.]+\.", tb_text)
    out = []
    for level, word in (("bachelor", "undergraduate"), ("master", "postgraduate")):
        value = re.search(rf"Think Big {word} scholarships are valued at [^.]+\.", main_text)
        if not value:
            continue
        facts = {"award value": value.group(0), "fee status": "international (overseas fee status)", "levels": [level],
                 "deadline": parse_date(deadline.group(1)) if deadline else None, "deadline_text": deadline.group(0) if deadline else None}
        out.append(("University of Bristol", f"Think Big {word.capitalize()} Scholarships", BRISTOL_TB, facts, f"{main_text} {tb_text}", BRISTOL))
    return out


UNIVERSITIES = [leeds, sheffield, bristol]


def main():
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    for collect in UNIVERSITIES:
        try:
            items = collect(f)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": collect.__name__, "name": None, "problems": [str(e)]})
            continue
        for uni, name, link, facts, text, page_url in items:
            value = facts.get("award value")
            fee = (facts.get("fee status") or "").lower()
            line, lo, hi, cur = money_line(value or "", "GBP", dollar=None)
            intl = "international" in fee
            pct = re.search(r"(\d{1,3})\s?%", value or "")
            r = record(
                SOURCE, f"{collect.__name__}/{link.rstrip('/').rsplit('/', 2)[-2] if '/scholarship/' in link else name}",
                name=name, url=link, source_url=page_url, sponsor=uni, provider_type="university", institution=uni,
                provider_country="GB", host_countries=["GB"], levels=facts.get("levels") or [], fields=[], nationalities=facts.get("nationalities") or [],
                domestic_only=not intl and bool(fee), intl_eligible=intl if fee else None,
                category=category_of(f"{name} {value or ''}"),
                amount_min=lo, amount_max=hi, currency=cur, amount_note=value,
                status="open" if (facts.get("status") or "").lower() == "open" else ("closed" if (facts.get("status") or "").lower() == "closed" else None),
                deadline=facts.get("deadline"),
                application_mode="automatic" if "automatic" in (facts.get("allocation") or "").lower() else "direct",
                description=f"{name}: {value}." if value else None, language="en",
                details={k: v for k, v in {"fee_status": facts.get("fee status"), "listed_status": facts.get("status"), "allocation": facts.get("allocation"),
                                           "restricted_to": facts.get("restricted_to"), "lead": facts.get("lead"),
                                           "deadline_text": facts.get("deadline_text"), **({"percent_off": int(pct.group(1))} if pct else {})}.items() if v},
                evidence={k: v for k, v in {"name": name, "amount": value, "eligibility": facts.get("countries_text") or (facts.get("fee status") if collect is leeds else None),
                                            "deadline": facts.get("deadline_text"), "restricted_to": facts.get("restricted_to")}.items() if v},
                review_state="auto_verified",
            )
            bad = check(r, text)
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

"""The University of York's funding pages (www.york.ac.uk/study/...): the undergraduate international scholarships,
the taught postgraduate funding pages for international and UK students, and the research funding pages, with each
award's own page. A page sets out its key points (funding, academic year, who it's open to, qualification level,
sometimes the number available or a deadline), then the details, contact and eligibility. York lists some outside
awards for its students (the John Monash, Saïd Foundation and Tan Kah Kee scholarships, government loans): those are
kept with their own sponsor. Chevening, Commonwealth, GREAT and Marshall pages are left to their own sources.
robots.txt disallows nothing on these pages.
Usage: python3 -I src_york.py
"""
import os
import re
import sys
import urllib.parse
from collections import deque

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, html_text, iso, money_line,
                    parse_date, record, write)

SOURCE = "york"
BASE = "https://www.york.ac.uk"
HUBS = ["/study/undergraduate/fees-funding/international/scholarships/", "/study/undergraduate/fees-funding/",
        "/study/postgraduate-taught/funding/international/", "/study/postgraduate-taught/funding/uk/", "/study/postgraduate-taught/funding/",
        "/study/postgraduate-research/funding/", "/study/postgraduate-research/funding/international/", "/study/international/fees-funding/"]
META = {"name": "The University of York's funding pages", "url": f"{BASE}/study/postgraduate-taught/funding/international/",
        "publisher": "University of York", "source_type": "university", "country": "GB",
        "terms": "robots.txt disallows nothing on these pages; awards reached from the funding pages"}
FOLLOW = re.compile(r"^/study/(?:undergraduate/fees-funding|postgraduate-taught/funding|postgraduate-research/funding|international/fees-funding)/[a-z0-9/-]*$")
SKIP = re.compile(r"chevening|commonwealth|great-scholarship|marshall|sponsorship|fee-status|living-costs|disabilit|/us-loans|friends-and-family|santander", re.I)
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
DATE = rf"\d{{1,2}}(?:st|nd|rd|th)? (?:{MONTHS}) 20\d\d"
LEVELS = {"undergraduate": "bachelor", "postgraduate taught": "master", "postgraduate research": "phd", "masters": "master", "phd": "phd"}
COVERS = {"tuition": r"tuition", "stipend": r"stipend|living costs|maintenance|living allowance", "travel": r"flights?|airfare|travel",
          "visa": r"\bvisa\b", "housing": r"accommodation", "insurance": r"insurance"}
SPECIAL = re.compile(r"\b(heritage|ethnic\w*|refugees?|asylum|sanctuary|forced migra\w*|care[- ]experienced|care leavers?|estranged|young carers?|"
                     r"aboriginal|torres strait|indigenous)\b", re.I)


def cut(s, n):
    s = clean(s) if s else None
    return s[:n] if s else None


def names_in(sentence):
    out = []
    for part in re.split(r",|;|\band\b|\bor\b", re.sub(r"\([^)]*\)", "", sentence)):
        name = re.sub(r"\s+only$", "", re.sub(r"^(?:the|students from)\s+", "", part.strip(" .'’"), flags=re.I), flags=re.I)
        code = iso(name)
        if code and code not in out:
            out.append(code)
    return out


def parse(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body
    h1 = main.select_one("h1")
    name = clean(h1.get_text(" ", strip=True)) if h1 else None
    facts = {}
    for w in main.select("div.uoy_key_point_wrapper"):
        k, v = w.select_one(".uoy_key_point_title"), w.select_one(".uoy_key_point_text")
        if k and v:
            facts[clean(k.get_text(" ", strip=True))] = clean(v.get_text(" ", strip=True))
    if (not name or "Funding" not in facts or urllib.parse.urlsplit(url).path in HUBS  # a funding hub lists awards; it isn't one
            or re.match(r"(?:Undergraduate|Postgraduate (?:taught|research)) funding for\b", name)):
        return None
    text = main.get_text("\n", strip=True)
    elig_at = text.rfind("\nEligibility\n")
    elig = text[elig_at + 13:] if elig_at >= 0 else ""
    elig = re.split(r"\n(?:Contact us|Related links|Discover more|Explore)\n", elig)[0]
    details_text = text[text.find("Scholarship details"):elig_at] if "Scholarship details" in text and elig_at > 0 else ""
    contact = re.search(rf"\n{re.escape(name)} contact details\n(.+?)(?=\nEligibility\n|\Z)", text, re.S)
    contact_lines = [l for l in (contact.group(1).split("\n") if contact else []) if l.strip()]
    emails = sorted({e for e in EMAIL.findall("\n".join(contact_lines)) if not re.match(r"^[a-z]+\.[a-z]+@", e)})
    outside = bool(emails) and not any(e.endswith("york.ac.uk") for e in emails)
    sponsor = next((l for l in reversed(contact_lines) if not EMAIL.search(l) and not re.search(r"\d{3}", l)), None) if outside else None
    by = re.search(r"(?:offered|funded|provided|administered|awarded) by (?:the )?([A-Z][^.,;()\n]{3,80})", details_text)
    if by and not re.search(r"York", by.group(1)):
        outside, sponsor = True, sponsor or clean(by.group(1))
    if not outside and re.search(r"Foundation|Council|Government|Ministry|Kah Kee|Monash|LPDP|COLFUTURO|BAföG|Lånekassen|Beca|Centennial|IODE|CIHR|"
                                 r"Canada Graduate|Punjab|Jansons|HESPAL|Palestinians", name) and "York" not in name:
        outside = True
    if outside and not sponsor:  # the award's own name, without the word scholarship ("China Scholarships Council", "Saïd Foundation")
        sponsor = clean(re.sub(r"\s*\b(?:Scholarships?|Programme|Loan Fund|Doctoral Program)\b\s*$", "", name)) or name
    level_text = (facts.get("Qualification level") or "").lower()
    levels = sorted({v for k, v in LEVELS.items() if k in level_text})
    if not levels:
        levels = ["bachelor"] if "/undergraduate/" in url else ["master"] if "/postgraduate-taught/" in url else ["phd"] if "/postgraduate-research/" in url else []
    open_to = facts.get("Open to") or ""
    full_list = (re.search(r"Open to (?:students|applicants) from ([^.\n]+)", elig) or re.search(r"Open to (?:students|applicants) from ([^.\n]+)", open_to)
                 or re.match(r"(?:Students|Applicants) from ([^.\n]+)", open_to))
    countries = [c for c in (names_in(full_list.group(1)) if full_list else []) if c != "GB"]
    domestic, intl = audience(f"{open_to}\n{elig}", "GB")
    if re.search(r"\bUK (?:\(home\) )?students\b|home fee", open_to, re.I) and not re.search(r"international", open_to, re.I):
        domestic, intl = True, False
    elif re.search(r"international|overseas", open_to, re.I) or countries:
        domestic, intl = False, True
    money = facts["Funding"]
    if re.search(r"[£€]", money) or re.search(r"\b(?:AUD|CAD|USD|NOK|SGD|NZD|EUR|GBP)\b|US\$", money):
        line, lo, hi, cur = money_line(money, "GBP", dollar="USD" if "US$" in money else None)
    else:  # "100% of tuition fees", or dollars of a currency the page doesn't name ("$U120,000", "$12,000")
        line, lo, hi, cur = None, None, None, None
    deadline, quote = None, None
    for k in ("Deadline", "Application deadline", "Closing date"):
        m = re.search(DATE, facts.get(k) or "")
        if m:
            deadline, quote = parse_date(re.sub(r"(\d)(st|nd|rd|th)", r"\1", m.group(0))), m.group(0)
            break
    if not deadline:
        for m in re.finditer(DATE, details_text):
            if re.search(r"deadline|apply by|closes|closing|submit", details_text[max(0, m.start() - 80):m.start()], re.I):
                d = parse_date(re.sub(r"(\d)(st|nd|rd|th)", r"\1", m.group(0)))
                if d and (deadline is None or d < deadline) and d >= TODAY.isoformat():
                    deadline, quote = d, m.group(0)
    automatic = bool(re.search(r"considered for this scholarship automatically|receive this scholarship automatically|not need to formally apply|"
                               r"awarded automatically", text, re.I))
    who = next((x for x in re.split(r"(?<=[.;:])\s+|\n", elig) if SPECIAL.search(x)
                and not re.search(r"encourag|welcom|particularly|priority|preference|research|heritage (?:sector|organisation)|in receipt of", x, re.I)), None)
    kind = category_of(name, default="scholarship")
    if re.search(r"\bloan\b|Lånekassen|BAföG|COLFUTURO", f"{name} {details_text}", re.I) and not re.search(r"scholarship", name, re.I):
        kind = "loan"
    elif re.search(r"discount", name, re.I):
        kind = "tuition_discount"
    covers = sorted(k for k, rx in COVERS.items() if re.search(rx, f"{facts['Funding']}\n{details_text}", re.I))
    return record(
        SOURCE, urllib.parse.urlsplit(url).path, name=name, url=url, apply_url=url, source_url=url,
        sponsor=sponsor or "University of York", provider_type=(
            "government" if sponsor and re.search(r"State|Government|Ministry|BAföG|Canadian Institutes|Canada Graduate|LPDP|COLFUTURO|Council|Lånekassen", sponsor)
            else "foundation" if sponsor and re.search(r"foundation|trust|fund\b", sponsor, re.I) else "other") if outside else "university", institution="University of York", provider_country="GB", host_countries=["GB"], levels=levels,
        fields=fields_in(f"{name}\n{details_text}") or ["any"], nationalities=countries if not domestic else [], domestic_only=domestic,
        intl_eligible=intl, category=kind, application_mode="automatic" if automatic else ("external" if outside else "direct"),
        covers=covers, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=facts["Funding"],
        deadline=deadline, eligibility=cut(elig, 2000), description=cut(details_text.replace("Scholarship details", "", 1) or open_to, 800),
        contact_emails=emails, language="en",
        details={k: v for k, v in {"open_to": open_to or None, "academic_year": facts.get("Academic year"),
                                   "places": facts.get("Number available"), "listed_by": "University of York" if outside else None,
                                   "restricted_to": cut(who, 300) if who else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": facts["Funding"] if (lo or hi) else None, "deadline": quote}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    queue, seen = deque(BASE + h for h in HUBS), set()
    records, rejected = [], []
    while queue and len(seen) < 300:
        url = queue.popleft()
        if url in seen:
            continue
        seen.add(url)
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": urllib.parse.urlsplit(url).path, "name": None, "problems": [str(e)]})
            continue
        for a in (BeautifulSoup(html, "lxml").select_one("main") or BeautifulSoup(html, "lxml")).select("a[href]"):
            nxt = urllib.parse.urljoin(url, a["href"]).split("#")[0].split("?")[0]
            path = urllib.parse.urlsplit(nxt).path
            if nxt.startswith(BASE) and FOLLOW.match(path) and not SKIP.search(path) and nxt not in seen:
                queue.append(nxt if nxt.endswith("/") else nxt + "/")
        r = parse(url, html)
        if not r or any(x["name"] == r["name"] and x["levels"] == r["levels"] for x in records):
            continue
        bad = check(r, html_text(html) or "")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"pages {len(seen)}, kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

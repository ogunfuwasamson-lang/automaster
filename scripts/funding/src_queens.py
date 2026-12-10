"""Queen's University's financial aid pages (www.queensu.ca/registrar/financial-aid): the award lists for future and
current undergraduate students, with and without an application, for specific groups (international, graduate and
professional) and by faculty. Each list page names its awards as headings, each followed by its terms. Awards whose
terms are "cross listed" with another page are read on that page. robots.txt asks for 10 seconds between requests and
disallows nothing on these pages.
Usage: python3 -I src_queens.py
"""
import os
import re
import sys
import urllib.parse
from collections import deque

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, html_text, money_line, record, write

SOURCE = "queens"
BASE = "https://www.queensu.ca"
ROOT = "/registrar/financial-aid"
META = {"name": "Queen's University's financial aid and awards pages", "url": f"{BASE}{ROOT}", "publisher": "Queen's University",
        "source_type": "university", "country": "CA",
        "terms": "robots.txt asks for 10 seconds between requests (Crawl-delay: 10) and disallows nothing on these pages"}
FOLLOW = re.compile(rf"^{ROOT}/(?:application-required|no-application-required|specific-students)(?:/[a-z0-9-]+)*$")
SKIP = re.compile(r"/government|/osap|/us-student-loans|/application-forms|/emergency|/tax", re.I)
NOT_AWARDS = re.compile(r"^(Awards? Open to All Students|Regional/High School Specific Awards|Faculty Specific Awards|Admission Awards|Renewal Eligibility|"
                        r"Eligibility|Overview|How to Apply|Deadlines?|Related Pages|Thank Your Donor|Contact|Questions|Important Dates|Note|"
                        r"Other Aid Options|Work Study|Other Financial Options|International and U\.S\. Students|Living Expenses|Unexpected Expenses|"
                        r"Making Changes|Changes in Your|Reassessment|Reasons Your Application|Appeal Procedures|Undergraduate Students$|Graduate, Third-Year|"
                        r"Government Student|Student Line of Credit|Parent\(s\)|Industrial Relations$|Rehabilitation Therapy$|T4A|"
                        r"Open to Students in Any Faculty|Please pay|Criteria$|Value$|Notification$|Application Process|(?:No )?Application Required$|"
                        r"Ontario Government Financial Aid|Future Students$|Upper Year$|Current Students$)", re.I)
RESTRICT = re.compile(r"(?:self-identif\w+ as|who identify as)[^.;]{0,120}|"
                      r"\b(?:to|for)\s+(?:an?\s+|one or more\s+|full-time\s+|undergraduate\s+|graduate\s+|deserving\s+)*"
                      r"(?:Black|Indigenous|First Nations|M[ée]tis|Inuit|racialized|visible minority|female|women|varsity|student[- ]athletes?)\b[^.;]{0,120}|"
                      r"\bmembers? of (?:the |a )?(?:Queen's |Gaels )?(?:varsity |intercollegiate )?[\w ]{0,30}team\b[^.;]{0,80}|"
                      r"\b(?:sons?|daughters?|children|dependants?) of (?:a |an )?(?:employees?|members?|staff)[^.;]{0,100}", re.I)


def cut(s, n):
    s = clean(s) if s else None
    return s[:n] if s else None


def stage_of(path):
    return ("international" if "/international" in path else "graduate" if "/graduate-professional" in path else
            "entrance" if "/future-students" in path else "in_course" if "/current-students" in path else "other")


def awards(html):
    """(award name, its terms) for each h3 in the page's content that is an award."""
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body
    for junk in main.select("nav, footer, header, form"):
        junk.decompose()
    for h in main.select("h3"):
        name = clean(h.get_text(" ", strip=True))
        if not name or NOT_AWARDS.match(name):
            continue
        parts = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            parts.append(sib.get_text(" ", strip=True))
        if not parts and h.parent:  # some lists wrap each award: heading and terms in one block
            parts = [clean(h.parent.get_text(" ", strip=True).replace(name, "", 1)) or ""]
        terms = clean(" ".join(p for p in parts if p))
        if terms and len(terms) > 40 and re.search(r"award|bursar|scholar|prize|grant|medal|need|achievement|established", terms, re.I):
            yield name, terms


def build(name, terms, url, n):
    path = urllib.parse.urlsplit(url).path
    stage = stage_of(path)
    line, lo, hi, cur = money_line(terms, "CAD", dollar="CAD")
    domestic, intl = audience(terms, "CA")
    if re.search(r"\binternational students?\b|study permit", f"{name} {terms}", re.I) and not domestic:
        domestic, intl = False, True
    who = next((m for m in RESTRICT.finditer(terms) if not re.search(r"prefer|priority", terms[max(0, m.start() - 80):m.start()], re.I)), None)
    graduate = stage == "graduate" or re.search(r"graduate students?|master|Ph\.?D|doctoral", terms, re.I) and not re.search(r"undergraduate", terms, re.I)
    professional = re.search(r"/(?:law|medicine)$", path) or re.search(r"Juris Doctor|\bJ\.?D\.? (?:program|students?)|\bM\.?D\.? (?:program|students?)|"
                                                                       r"medical students?|School of Medicine|law students?", terms)
    levels = [] if professional else ["master", "phd"] if graduate else ["bachelor"]  # a JD or MD is a professional degree
    automatic = "/no-application-required" in path
    return record(
        SOURCE, f"{path}#{n}", name=name, url=url, apply_url=url, source_url=url, sponsor="Queen's University", provider_type="university",
        institution="Queen's University", provider_country="CA", host_countries=["CA"], levels=levels, fields=fields_in(f"{name} {terms}") or ["any"],
        domestic_only=domestic, intl_eligible=intl, category=category_of(name), application_mode="automatic" if automatic else "via_university",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=line, eligibility=terms[:2000], description=terms[:600],
        language="en",
        details={k: v for k, v in {"stage": stage, "list": clean(path.rsplit("/", 1)[-1].replace("-", " ")),
                                   "need_based": True if re.search(r"financial need", terms, re.I) else None,
                                   "renewable": True if re.search(r"\brenewable\b", terms, re.I) else None,
                                   "restricted_to": cut(who.group(0), 300) if who else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": line}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=10.0)
    queue, seen = deque([f"{BASE}{ROOT}/application-required", f"{BASE}{ROOT}/no-application-required", f"{BASE}{ROOT}/specific-students"]), set()
    records, rejected, names, cross = [], [], set(), 0
    while queue and len(seen) < 80:
        url = queue.popleft()
        if url in seen:
            continue
        seen.add(url)
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": urllib.parse.urlsplit(url).path, "name": None, "problems": [str(e)]})
            continue
        for a in BeautifulSoup(html, "lxml").select("a[href]"):
            nxt = urllib.parse.urljoin(url, a["href"]).split("#")[0].split("?")[0].rstrip("/")
            path = urllib.parse.urlsplit(nxt).path
            if nxt.startswith(BASE) and FOLLOW.match(path) and not SKIP.search(path) and nxt not in seen:
                queue.append(nxt)
        text = html_text(html) or ""
        for n, (name, terms) in enumerate(awards(html), 1):
            if re.search(r"cross[- ]listed", terms, re.I) and len(terms) < 200:
                cross += 1
                continue
            if (name, terms[:80]) in names:  # the same award on two lists
                continue
            names.add((name, terms[:80]))
            r = build(name, terms, url, n)
            bad = check(r, text)
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"pages {len(seen)}, kept {len(records)}, rejected {len(rejected)}, cross-listed skipped {cross}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

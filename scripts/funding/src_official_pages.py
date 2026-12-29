"""Programmes whose own central site refuses automated requests, collected from the other official pages that publish
them (founder, 5 dec 2026: "for all the sites that refuse a crawler, find other ways to get the information"):

- GREAT Scholarships (British Council and UK universities): study-uk.britishcouncil.org refuses automated requests, so
  each participating university's own GREAT Scholarships page (its countries, award and deadline) is read instead.
- Chinese Government Scholarship (China Scholarship Council): campuschina.org and csc.edu.cn refuse automated requests,
  so each Chinese embassy's own notice for its country (its deadline and route) is read instead.

The pages were found with a web search and are listed below with what they are; each is fetched politely (robots.txt
obeyed) and every fact is quoted from it. Blocks are never worked around: no disguised user agent, no bot-protection
bypass. Add pages to the lists as more are found.
Usage: python3 -I src_official_pages.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COUNTRIES, EMAIL, TODAY, Blocked, Fetcher, HTTPError, check, clean, money_line, norm_for_match, on_page, parse_date, read, record, source_files, write)

# (university, its GREAT Scholarships page[, the page's own words naming who it's for])
# the third is needed where a page also names every country in the scheme, or last year's: without it the record says "check"
GREAT = [
    ("The University of Manchester", "https://www.manchester.ac.uk/study/international/finance-and-scholarships/funding/great-scholarships/index.htm"),
    ("University of Bath", "https://www.bath.ac.uk/campaigns/great-scholarship-2027/"),
    ("UWE Bristol", "https://www.uwe.ac.uk/courses/funding/scholarships-and-bursaries/great-scholarships"),
    ("Cranfield University", "https://www.cranfield.ac.uk/funding/funding-opportunities/great-scholarships"),
    ("University of Reading", "https://www.reading.ac.uk/ready-to-study/study/fees-and-funding/fees-and-funding-pg/great-scholarships"),
    ("University College Birmingham", "https://www.ucb.ac.uk/student-support/financial-support/scholarships-and-waivers/great-scholarship"),
    ("University of Southampton", "https://cdn.southampton.ac.uk/study/fees-funding/scholarships/scholarships-great-usa"),
    ("University of Southampton (Nigeria)", "https://www.southampton.ac.uk/study/fees-funding/scholarships/partnerships-great-nigeria"),
    ("Anglia Ruskin University", "https://www.aru.ac.uk/international/international-scholarships/great-scholarship", "be a passport holder from Egypt, Mexico or Nigeria"),
    ("Brunel University of London", "https://www.brunel.ac.uk/scholarships/great-scholarships-2027"),
    ("Imperial College London", "https://www.imperial.ac.uk/study/fees-and-funding/scholarships-search/great---imperial-college-london-scholarship-20272028.php",
     "be a passport holder and a resident of one of the eligible countries: Germany, Ghana, Italy, Spain or United States of America (USA)"),
    ("King's Business School", "https://www.kcl.ac.uk/business/postgraduate/great-scholarships"),
    ("Lancaster University", "https://www.lancaster.ac.uk/study/fees-and-funding/scholarships-and-bursaries/great-scholarships/"),
    ("Loughborough University", "https://lboro.ac.uk/study/postgraduate/fees-funding/masters-funding/great-scholarships/",
     "Providing a £10,000 tuition fee discount for postgraduate students from Germany and Nigeria"),
    ("Robert Gordon University", "https://www.rgu.ac.uk/study/finance-funding/funding-and-scholarships/great-scholarship", "students must be a citizen from Egypt, India or Kenya"),
    ("Royal Holloway, University of London", "https://www.royalholloway.ac.uk/studying-here/fees-and-funding/scholarships/royal-holloway-great-scholarships/",
     "Tuition fee reduction of £10,000 for a postgraduate student from Turkiye"),
    ("Sheffield Hallam University", "https://www.shu.ac.uk/funding/scholarships-and-bursaries/great-scholarships"),
    ("University of Bristol", "https://www.bristol.ac.uk/students/support/finances/scholarships/great-scholarships/", "have permanent residency and a passport for India, Malaysia, or the USA"),
    ("University of Edinburgh", "https://registryservices.ed.ac.uk/scholarships-and-student-funding/prospective-postgraduates/funding-for-international-students/great"),
    ("University of Glasgow", "https://www.gla.ac.uk/scholarships/greatscholarships2027/"),
    ("University of Kent", "https://www.kent.ac.uk/scholarships/search/FNADGGPNTT01",
     "passport holder and live in India, Kenya, Nigeria, Pakistan, Thailand, or Türkiye"),
    ("University of Nottingham", "https://www.nottingham.ac.uk/pgstudy/funding/great-scholarships"),
    ("University of Portsmouth", "https://www.port.ac.uk/study/international-students/great-scholarships-2027", "applicants must be permanent residents and passport holders of Indonesia or Kenya"),
    ("University of Surrey (Egypt)", "https://www.surrey.ac.uk/fees-and-funding/scholarships-and-bursaries/great-scholarships-egypt"),
    ("University of Surrey (Ghana)", "https://www.surrey.ac.uk/fees-and-funding/scholarships-and-bursaries/great-scholarships-ghana"),
    ("University of Westminster", "https://www.westminster.ac.uk/study/fees-and-funding/scholarships/great-scholarships", "is open to overseas fee-paying students from India and Vietnam"),
    ("University of York", "https://www.york.ac.uk/study/international/fees-funding/great-scholarships/", "applicants must be permanent residents and passport holders of China, Kenya, Nigeria or USA"),
]
# (country the notice is for, the embassy's notice)
CGS = [
    ("US", "https://us.china-embassy.gov.cn/eng./lxfw/studyinchina/chinesegovernmentscholarship/202501/t20250104_11527005.htm"),
    ("ID", "https://id.china-embassy.gov.cn/eng/whjy/lxxx/202610/t20261027_12047772.htm"),
]
# (country the embassy serves, the Japanese embassy's MEXT page): applicants apply through the embassy of their nationality
MEXT = []  # emb-japan.go.jp refuses automated requests (403, 5 dec 2026): the pages found by search are listed in the runbook
# (country, the Korean embassy's Global Korea Scholarship notice on mofa.go.kr)
GKS = []  # mofa.go.kr doesn't answer from this network (5 dec 2026): its notices are listed in the runbook
DATE = r"\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:January|February|March|April|May|June|July|August|September|October|November|December),? 20\d{2}|" \
       r"(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}(?:st|nd|rd|th)?,? 20\d{2}"


def page(f, url):
    s = BeautifulSoup(f.get(url), "lxml")
    h1 = s.select_one("main h1") or s.select_one("h1")
    title = clean(h1.get_text(" ", strip=True)) if h1 else None  # read before the page's furniture is taken out
    main = s.select_one("main") or s.select_one("#content") or s.select_one("article") or s
    for t in main(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    text = clean(main.get_text(" ", strip=True)) or ""
    return title, (text if not title or title in text else f"{title} {text}")


def countries_named(text, home="GB"):
    """the countries a page names. the longest name goes first and is used up, so "DR Congo" isn't also Congo, "South
    Sudan" isn't Sudan, and "Latin America" isn't the United States."""
    t = re.sub(r"northern ireland|\b(latin|central|south|north)\s+america\b", " ", text, flags=re.I)  # a part of the UK, not Ireland; regions
    t = re.sub(r"\bU\.?S\.?A\b", "United States", t)
    t = " " + norm_for_match(t) + " "
    names = sorted({(norm_for_match(n), code) for code, c in COUNTRIES.items() for n in c["names"] if len(norm_for_match(n)) > 3}, key=lambda x: (-len(x[0]), x))
    out = set()
    for name, code in names:
        if f" {name} " in t:
            out.add(code)
            t = t.replace(f" {name} ", "  ")
    return sorted(out - {home})  # the host country itself is never an applicant country


def next_deadline(text):
    best = None
    for m in re.finditer(DATE, text):
        around = text[max(0, m.start() - 140): m.end() + 30]
        if not re.search(r"deadline|clos|apply by|application by|submit|before", around, re.I):
            continue
        d = parse_date(m.group(0).replace(",", "").replace(" of ", " "))
        if d and d >= TODAY.isoformat() and (best is None or d < best[0]):
            best = (d, clean(text[max(0, m.start() - 100): m.end() + 5]))
    return best


OFFER = re.compile(r"(?:scholarships?|awards?)[^.]{0,120}?\b(?:to|for) students (?:in|from) ([^.;]{3,200}?)(?=\s+(?:applying|who|with|for one|for eligible|studying)\b|[.;]|$)", re.I)


def great(f, uni, url, text, title, words=None):
    # the university's own offer ("3 scholarships to students in Germany, Greece and Nigeria"), not every programme
    # country the page mentions (4 dec 2026 review: Manchester's page names all 18, but offers to three)
    offers = ([words] if on_page(words, text) else []) if words else [m.group(1) for m in OFFER.finditer(text)]
    nats = sorted({c for o in offers for c in countries_named(o)})
    from_offer = bool(nats)
    if not nats:
        nats = countries_named(text)
    # the award's own sentence ("Scholarships worth £10,000 ..."), not a fee or a total elsewhere on the page
    sentences = re.split(r"(?<=[.!?])\s+", text)
    award = "\n".join(x for x in sentences if re.search(r"scholarship|award|worth|value", x, re.I) and re.search(r"£\s?\d", x) and len(x) < 400)
    line, lo, hi, cur = money_line(award, None, dollar=None)
    dl = next_deadline(text)
    at = re.sub(r" \([^)]*\)$", "", uni)  # a university with a page for each country
    return record(
        "great", re.sub(r"[^a-z0-9]+", "-", uni.lower()).strip("-"),
        name=f"GREAT Scholarships at {uni}",
        url=url, apply_url=url, source_url=url,
        sponsor=f"British Council (GREAT Britain campaign) and {at}",
        provider_type="university", institution=at, provider_country="GB", host_countries=["GB"],
        levels=["master"], fields=["any"], nationalities=nats, domestic_only=False, intl_eligible=True,
        category="scholarship", amount_min=lo, amount_max=hi, currency=cur, amount_period="one_off" if lo else None, amount_note=line,
        deadline=dl[0] if dl else None, deadlines=[{"date": dl[0], "label": dl[1]}] if dl else [],
        application_mode="direct",
        description=f"{at}'s GREAT Scholarships, co-funded by the British Council's GREAT campaign, for postgraduate (taught master's) students from the countries named on its page.",
        contact_emails=sorted(set(EMAIL.findall(text)))[:3], language="en",
        details={"page_title": title, "countries_from": "the university's offer sentence" if from_offer else "every country the page names (check)",
                 "found_by": "web search: study-uk.britishcouncil.org refuses automated requests"},
        evidence={k: v for k, v in {"name": title, "amount": line, "deadline": dl[1] if dl else None,
                                    "countries": offers[0] if from_offer else None}.items() if v},
        review_state="auto_verified" if from_offer else "needs_review",
    )


def cgs(f, code, url, text, title):
    dl = next_deadline(text)
    type_a = bool(re.search(r"type a", text, re.I))
    return record(
        "cgs", code.lower(),
        name=f"Chinese Government Scholarship: applicants from {COUNTRIES.get(code, {}).get('name', code)}",
        url=url, apply_url="https://www.campuschina.org/", source_url=url,
        sponsor="Ministry of Education of the People's Republic of China (China Scholarship Council), through the Chinese embassy",
        provider_type="government", provider_country="CN", host_countries=["CN"],
        levels=["bachelor", "master", "phd"], fields=["any"], nationalities=[code], domestic_only=False, intl_eligible=True,
        category="scholarship", full_funding=None,
        deadline=dl[0] if dl else None, deadlines=[{"date": dl[0], "label": dl[1]}] if dl else [],
        application_mode="direct",
        description=f"The Chinese Government Scholarship as announced by the Chinese embassy for applicants from {COUNTRIES.get(code, {}).get('name', code)}"
                    f"{' (Type A: applications through the embassy)' if type_a else ''}. Applications are made online through the CSC portal by the embassy's deadline.",
        contact_emails=sorted(set(EMAIL.findall(text)))[:3], language="en",
        details={"page_title": title, "route": "Type A (embassy)" if type_a else None, "found_by": "web search: campuschina.org refuses automated requests"},
        evidence={k: v for k, v in {"name": title, "deadline": dl[1] if dl else None}.items() if v},
        review_state="auto_verified",
    )


def any_deadline(text):
    """the latest full date stated next to a deadline (past or not): an embassy's yearly closing date."""
    best = None
    for m in re.finditer(DATE, text):
        around = text[max(0, m.start() - 140): m.end() + 30]
        if re.search(r"deadline|clos|submi|until|by", around, re.I):
            d = parse_date(m.group(0).replace(",", ""))
            if d and (best is None or d > best[0]):
                best = (d, clean(text[max(0, m.start() - 100): m.end() + 5]))
    return best


def embassy(prog):
    def build(f, code, url, text, title):
        dl = next_deadline(text) or any_deadline(text)
        under = bool(re.search(r"undergraduate|u_mext|gks-u", f"{title} {url}", re.I))
        country = COUNTRIES.get(code, {}).get("name", code)
        host, sponsor, name = (("JP", "Ministry of Education, Culture, Sports, Science and Technology of Japan (MEXT), through the Japanese embassy",
                                f"Japanese Government (MEXT) Scholarship{' (undergraduate)' if under else ' (research students)'}: applicants from {country}")
                               if prog == "mext" else
                               ("KR", "National Institute for International Education of Korea (NIIED), through the Korean embassy",
                                f"Global Korea Scholarship{' (undergraduate)' if under else ''}: applicants from {country}"))
        return record(
            prog, f"{code.lower()}-{'u' if under else 'r'}-{re.sub(r'[^a-z0-9]+', '', url.lower())[-12:]}",
            name=name, url=url, source_url=url, sponsor=sponsor, provider_type="government", provider_country=host, host_countries=[host],
            levels=["bachelor"] if under else ["master", "phd"], fields=["any"], nationalities=[code], domestic_only=False, intl_eligible=True,
            category="scholarship", full_funding=True,
            deadline=dl[0] if dl else None, deadlines=[{"date": dl[0], "label": dl[1]}] if dl else [],
            application_mode="nomination",
            description=f"The {'MEXT' if prog == 'mext' else 'Global Korea'} scholarship's embassy route for applicants from {country}: the embassy screens applicants and "
                        "recommends them to the government, which pays tuition, a monthly allowance and travel. Each year's call is posted on this page.",
            contact_emails=sorted(set(EMAIL.findall(text)))[:3], language="en",
            details={"page_title": title, "route": "embassy recommendation", "found_by": "web search of official embassy pages"},
            evidence={k: v for k, v in {"name": title, "deadline": dl[1] if dl else None}.items() if v},
            review_state="auto_verified",
        )
    return build


def main():
    f = Fetcher(delay=1.5)
    out = {"great": ([], []), "cgs": ([], []), "mext": ([], []), "gks": ([], [])}
    last = {k: {r["source_url"]: r for r in read(k)} if all(map(os.path.exists, source_files(k))) else {} for k in out}
    for key, items, build in (("great", GREAT, great), ("cgs", CGS, cgs), ("mext", MEXT, embassy("mext")), ("gks", GKS, embassy("gks"))):
        for who, url, *words in items:
            try:
                title, text = page(f, url)
            except (HTTPError, Blocked) as e:
                if url in last[key]:  # it didn't answer today, or no longer lets us in: what it said when it did still stands, with its own date
                    out[key][0].append(last[key][url])
                    print(key, "kept from last time:", url, e)
                else:
                    out[key][1].append({"source_ref": url, "name": str(who), "problems": [str(e)]})
                continue
            r = build(f, who, url, text, title, *words)
            bad = check(r, text)
            (out[key][1] if bad else out[key][0]).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write("great", {"name": "GREAT Scholarships, from the universities' own pages", "url": "https://study-uk.britishcouncil.org/scholarships-funding/great-scholarships",
                    "publisher": "British Council and UK universities", "source_type": "university", "country": "GB",
                    "terms": "study-uk.britishcouncil.org refuses automated requests; each university's own page is read (robots.txt obeyed)"}, *out["great"])
    if out["mext"][0]:
        write("mext", {"name": "Japanese Government (MEXT) Scholarship, from Japanese embassies' pages", "url": "https://www.studyinjapan.go.jp/en/planning/scholarships/mext-scholarships/",
                   "publisher": "MEXT (Japan), via its embassies", "source_type": "manual", "country": "JP",
                   "terms": "embassies' own pages, found by web search (robots.txt obeyed)"}, *out["mext"])
    if out["gks"][0]:
        write("gks", {"name": "Global Korea Scholarship, from Korean embassies' notices", "url": "https://www.studyinkorea.go.kr/",
                  "publisher": "NIIED (Korea), via its embassies", "source_type": "manual", "country": "KR",
                  "terms": "embassies' own notices on mofa.go.kr, found by web search (robots.txt obeyed)"}, *out["gks"])
    write("cgs", {"name": "Chinese Government Scholarship, from Chinese embassies' notices", "url": "https://www.campuschina.org/",
                  "publisher": "Ministry of Education of China / China Scholarship Council, via embassies", "source_type": "manual", "country": "CN",
                  "terms": "campuschina.org and csc.edu.cn refuse automated requests; embassies' own notices are read (robots.txt obeyed)"}, *out["cgs"])


if __name__ == "__main__":
    main()

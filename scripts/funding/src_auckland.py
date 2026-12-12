"""The University of Auckland's scholarship pages (www.auckland.ac.nz/en/study/scholarships-and-awards/find-a-scholarship/
...): every scholarship, award and prize in the site's sitemap, read from the facts each page carries in its own data
attributes (application status, applicable study, opening and closing dates, often two rounds a year, tenure, what
it's for, number on offer, how often, value) and its description. Who it's for (international students, New Zealand
citizens and residents, Māori or Pacific students) comes from the page's words; the full rules are in each award's
regulations, linked as its address for them. robots.txt has no rule for these pages.
Usage: python3 -I src_auckland.py [max_pages]
"""
import html as htmllib
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, parse_date, period_in,
                    record, requirements_in, write)

SOURCE = "auckland"
BASE = "https://www.auckland.ac.nz"
INSTITUTION = "Waipapa Taumata Rau, University of Auckland"
META = {"name": "The University of Auckland's scholarships, awards and prizes", "url": f"{BASE}/en/study/scholarships-and-awards/find-a-scholarship.html",
        "publisher": "University of Auckland", "source_type": "university", "country": "NZ",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.auckland\.ac\.nz/en/study/scholarships-and-awards/find-a-scholarship/[^/]+\.html$")
DATE = re.compile(r"\b\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d\b")
WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
RESTRICT = re.compile(r"\b(?:M[āa]ori|Pacific|Pasifika|Pacific Island|female|women)\s+(?:and Pacific\s+)?(?:students?|applicants?|candidates?|"
                      r"scholars?|researchers?|graduates?)\b[^.;]{0,100}|"
                      r"\b(?:students?|applicants?|candidates?) (?:from|of) (?:M[āa]ori|Pacific|refugee)(?: or Pacific)? (?:descent|backgrounds?|heritage|whakapapa)[^.;]{0,80}|"
                      r"\b(?:sons?|daughters?|children|dependants?|dependents?|descendants?) of (?:a |an )?(?:current |former |deceased )?"
                      r"(?:employees?|members?|staff|veterans?)[^.;]{0,100}", re.I)


# degree abbreviations and stages the shared level words don't know (applicable study: "Part II of BE(Hons)", "Any year
# of an MBChB", "Stage I Italian", "Completion of LLB"); MBChB, New Zealand's medical degree, is a bachelor's
NZ_LEVEL = [("bachelor", re.compile(r"\b(?:MBChB|LLB|BA|BSc|BCom|BE|BPharm|BHSc|BNurs|BArch|BDes|BFA|BMus|BProp|BTech|BEd\w*|BPP|BSW|BOptom|"
                                    r"B[A-Z][a-z]+\w*\(Hons\)|Stage I{1,3}|Part I{1,3}|Part IV|conjoint)\b")),
            ("master", re.compile(r"\b(?:MA|MSc|MBA|LLM|MEd|MPH|MProfStuds|MEngSt|MArch\w*|MFA|MMus|MHSc|PGDip\w*|PGCert\w*|"
                                  r"Master of \w+|postgraduate diploma)\b")),
            ("phd", re.compile(r"\b(?:PhD|DMA|EdD|DClinPsy|DocFA|doctoral|doctorate)\b", re.I))]


def nz_levels(text):
    return [k for k, rx in NZ_LEVEL if rx.search(text or "")]


def preferred(text, start):
    before = text[:start]
    one = before.rfind(". ")
    two = before.rfind(". ", 0, one) if one > 0 else -1
    return bool(re.search(r"prefer|priority|first consideration|encouraged to apply", text[two + 1 if two >= 0 else 0:start], re.I))


def days(text):
    return sorted({d for d in (parse_date(x) for x in DATE.findall(text or "")) if d})


def convert(url, raw):
    s = BeautifulSoup(raw, "lxml")
    main = s.select_one("main") or s.body or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    facts = {k: clean(htmllib.unescape(v)) or "" for k, v in re.findall(r'data-scholarship-([a-z-]+)="([^"]*)"', raw)}
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None  # on one line
    if not name or "value" not in facts:
        return None, page_text
    lead = h1.find_next("p")
    lead = clean(lead.get_text(" ", strip=True)) if lead else None
    about = next((clean(p.get_text(" ", strip=True)) for p in (main.find(id="About-the-scholarship") or main).find_all_next("p")
                  if len(p.get_text(strip=True)) > 80 and "Application status" not in p.get_text()), None)
    regs = next((urllib.parse.urljoin(BASE, a["href"]) for a in main.find_all("a", href=True) if a["href"].lower().endswith(".pdf")
                 and "regulation" in (a.get_text(" ") + a["href"]).lower()), None)
    status_text = facts.get("application-status", "")
    closing = facts.get("closing-date", "")
    opening = facts.get("opening-date", "")
    value = facts.get("value", "")
    study = facts.get("applicable-study", "")
    use = facts.get("use", "")
    words = " ".join(x for x in [name, lead, study, use, about] if x)
    line, lo, hi, cur = money_line(value, "NZD", dollar="NZD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    closes = days(closing)
    opens = [d for d in days(opening) if d > TODAY.isoformat()]
    automatic = bool(re.search(r"no application required", f"{status_text} {closing}", re.I))
    nominated = bool(re.search(r"\bnominat", f"{closing} {status_text}", re.I))
    status = None
    if not [d for d in closes if d >= TODAY.isoformat()] and not opens and re.search(r"not currently open|closed", status_text, re.I):
        status = "closed"
    dom, intl = audience(words, "NZ")
    # "International students" in its name or study; not "360 International", the university's own exchange programme
    if re.search(r"\binternational (students?|applicants?)\b", f"{name} {study}", re.I) and not re.search(r"\bdomestic\b", study, re.I):
        intl = True
        dom = False if dom is None else dom
    n = re.match(r"^\s*(?:up to\s+)?(\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten)\b", facts.get("number-on-offer", ""), re.I)
    count = (int(n.group(1)) if n.group(1).isdigit() else WORDS[n.group(1).lower()]) if n else None
    who = next((m for m in RESTRICT.finditer(words) if not preferred(words, m.start())), None)
    levels = sorted((set(levels_in(study)) | set(nz_levels(study))) - {"language", "vocational"}) \
        or sorted((set(levels_in(f"{name} {use}")) | set(nz_levels(name))) - {"language", "vocational"})
    category = "prize" if use.lower() == "prize" else (category_of(name, default="") or category_of(f"{use} {name}"))
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": closing if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1].replace(".html", ""), name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="NZ", institution=INSTITUTION, host_countries=["NZ"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {study}"))) or ["any"], domestic_only=dom, intl_eligible=intl, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value or None, awards_count=count, opens_on=opens[0] if opens else None, deadline=None,
        deadlines=[{"date": d, "label": "Closing date"} for d in closes], status=status,
        application_mode="automatic" if automatic else "via_university" if nominated else "direct",
        requirements=requirements_in(words), description=clean(" ".join(x for x in [lead, about] if x)) or None,
        eligibility=clean(f"{study}. {use}") if study or use else None, language="en",
        details={k: v for k, v in {"application_status": status_text or None, "applicable_study": study or None, "opening_date": opening or None,
                                   "closing_date": closing or None, "tenure": facts.get("tenure") or None, "for": use or None,
                                   "number_on_offer": facts.get("number-on-offer") or None, "offer_rate": facts.get("offer-rate") or None,
                                   "regulations": regs, "restricted_to": clean(who.group(0))[:300] if who else None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    robots = f.get(f"{BASE}/robots.txt", cache=False)
    queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots) or [f"{BASE}/sitemap.xml"]
    seen, urls = set(), set()
    while queue:
        sm = queue.pop(0).replace("&amp;", "&")
        if sm in seen:
            continue
        seen.add(sm)
        body = f.get(sm)
        locs = [u.strip() for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            urls |= {u for u in locs if PAGE.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected = [], []
    for i, url in enumerate(urls[:limit] if limit else urls, 1):
        ref = url.rsplit("/", 1)[-1].replace(".html", "")
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a scholarship page (no facts)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 100 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""The University of Surrey's scholarships, bursaries and studentships (www.surrey.ac.uk/fees-and-funding/
scholarships-and-bursaries/<award> and /studentships/<project>): every award page in the site's sitemap, read from its key
information table (study level, which students, what it's based on, amount), its eligibility criteria, how to apply and
any deadline it states. robots.txt has no rule for these pages.
Usage: python3 -I src_surrey.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, parse_date, period_in,
                    record, requirements_in, write)

SOURCE = "surrey"
BASE = "https://www.surrey.ac.uk"
INSTITUTION = "University of Surrey"
META = {"name": "The University of Surrey's scholarships, bursaries and studentships", "url": f"{BASE}/fees-and-funding/scholarships-and-bursaries",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.surrey\.ac\.uk/fees-and-funding/(scholarships-and-bursaries|studentships)/(?!frequently-asked)[^/]+/?$")
LEVEL = {"undergraduate": ["bachelor"], "postgraduate": ["master"], "postgraduate taught": ["master"], "postgraduate research": ["phd"],
         "phd": ["phd"], "foundation year": ["language"]}
DEADLINE = re.compile(r"\b(?:deadline|closing date|close[sd]? on|apply by|applications? close)\b[^.]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)
GROUP = re.compile(r"\b(care leavers?|care[- ]experienced|estranged|asylum seekers?|refugees?|women|female|black|disabilit\w*|"
                   r"(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)


def section(main, anchor, titles):
    box = main.find(id=anchor)
    if not box:
        h = next((x for x in main.find_all(["h2", "h3"]) if (clean(x.get_text(" ", strip=True)) or "").lower() in titles), None)
        box = h.parent if h else None
    if not box:
        return None
    for h in box.find_all(["h2", "h3"]):
        h.extract()
    # list items joined with semicolons, so a quoted requirement stops at the end of its item
    return clean(" ".join(x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in box.find_all(["p", "li"]))) or None


STUDENTSHIP = ("start date", "duration", "application deadline", "funding source", "funding information")


def studentship_facts(main):
    """a studentship's facts: <div><h2>Label</h2> value</div> blocks."""
    out, when = {}, None
    for h in main.find_all("h2"):
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        if label not in STUDENTSHIP:
            continue
        box = h.parent
        t = box.find("time", attrs={"datetime": True})
        if label == "application deadline" and t:
            when = t["datetime"][:10]
        items = [clean(li.get_text(" ", strip=True)) for li in box.find_all("li")]
        out[label] = "; ".join(x for x in items if x) if items else (clean(box.get_text(" ", strip=True).replace(h.get_text(" ", strip=True), "", 1)) or "")
    return out, when


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None  # on one line
    info = {}
    for tr in main.select("table tr"):
        th, td = tr.find("th"), tr.find("td")
        if th and td:
            info[(clean(th.get_text(" ", strip=True)) or "").lower()] = clean(td.get_text(" ", strip=True)) or ""
    project, when = studentship_facts(main) if "/studentships/" in url else ({}, None)
    if not name or not (info or project):
        return None, page_text
    lead = h1.find_next("p")
    lead = clean(lead.get_text(" ", strip=True)) if lead else None
    elig = section(main, "eligibility", ("eligibility criteria", "eligibility"))
    how = section(main, "apply", ("how to apply",))
    amount = info.get("amount") or info.get("value") or ""
    if project and not amount:  # a studentship: the stipend, its largest yearly figure ("EPSRC plus £5,000 p.a. = £26,805 p.a.")
        a = max(re.findall(r"£\s?\d[\d,]*\s*p\.?\s?a\.?", project.get("funding information", "")), key=lambda x: float(re.sub(r"[^\d]", "", x)), default="")
        amount = a
    student = info.get("student") or ""
    words = " ".join(x for x in [lead, elig, how] if x)
    line, lo, hi, cur = money_line(amount, "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", amount) else (None, None, None, None)
    dom, intl = audience(words, "GB")
    if student:
        intl = bool(re.search(r"international|overseas|eu\b", student, re.I))
        dom = bool(re.search(r"\bhome\b|\buk\b", student, re.I)) and not intl
    levels = sorted({x for part in re.split(r",\s*|\s+and\s+", (info.get("study level") or "").lower()) for k, v in LEVEL.items() if part.strip() == k for x in v}
                    - {"language"}) or sorted(set(levels_in(f"{name} {lead or ''}")) - {"language", "vocational"})
    if "/studentships/" in url and not levels:
        levels = ["phd"]
    m = DEADLINE.search(page_text)
    closes = when or (parse_date(m.group(1)) if m else None)
    deadline_quote = project.get("application deadline") if when else (m.group(0) if m else None)
    automatic = bool(re.search(r"no need to apply|awarded automatically|automatically (considered|assessed)|you do not need to apply", words, re.I))
    group = [x for x in re.split(r"(?<=[.;])\s+", " ".join(t for t in [lead, elig] if t)) if GROUP.search(x)
             and not re.search(r"prefer|priority|encouraged", x, re.I)][:1]
    if GROUP.search(name):  # the name says who it's for ("Care Leaver and Estranged Student Bursary")
        group = [f"{name} (who it's for, from its name)"]
    kind = "studentship" if "/studentships/" in url else None
    category = kind or category_of(name, default="") or category_of(f"{name} {amount}")
    if re.search(r"\b(off|discount|reduction)\b.{0,30}\btuition|tuition fee (discount|waiver|reduction)", amount, re.I):
        category = "tuition_discount"
    evidence = {k: v for k, v in {"name": name, "amount": amount if (lo or hi) else None, "deadline": deadline_quote if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").split("/fees-and-funding/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {lead or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(amount) if (lo or hi) else None,
        amount_note=amount or None, deadline=closes if closes and closes >= "2024-01-01" else None,
        deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=lead, eligibility=elig,
        language="en",
        details={k: v for k, v in {"key_information": info or None, "studentship": {k2: v2 for k2, v2 in project.items() if v2} or None, "how_to_apply": how,
                                   "restricted_to": clean(group[0])[:300] if group else None}.items() if v},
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
        try:
            body = f.get(sm)
        except (HTTPError, Blocked):
            continue
        locs = [u.strip() for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            urls |= {u for u in locs if PAGE.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected = [], []
    for i, url in enumerate(urls[:limit] if limit else urls, 1):
        ref = url.rstrip("/").split("/fees-and-funding/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no key information)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

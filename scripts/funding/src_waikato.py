"""The University of Waikato's scholarship pages (www.waikato.ac.nz/study/scholarships/find-a-scholarship/<award>/): every
scholarship in the site's sitemap, read from each page's header (whether it's accepting applications, closing date),
its key details (value, study levels, subject areas) and its description and eligibility. robots.txt asks for 10 seconds
between requests, which this keeps (about 15 minutes).
Usage: python3 -I src_waikato.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, parse_date, period_in,
                    record, requirements_in, write)

SOURCE = "waikato"
BASE = "https://www.waikato.ac.nz"
INSTITUTION = "University of Waikato"
META = {"name": "The University of Waikato's scholarships", "url": f"{BASE}/study/scholarships/find-a-scholarship/", "publisher": INSTITUTION,
        "source_type": "university", "country": "NZ", "terms": "robots.txt's 10-second delay kept; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.waikato\.ac\.nz/study/scholarships/find-a-scholarship/[^/]+/?$")
LEVEL = {"entrance": "bachelor", "school leaver": "bachelor", "undergraduate": "bachelor", "honours": "bachelor", "postgraduate": "master",
         "masters": "master", "master's": "master", "doctoral": "phd", "phd": "phd", "sub-degree": "vocational", "foundation": "language"}
GROUP = re.compile(r"\b(M[āa]ori(?!\s+(?:Visual|Studies|Language|Health|Development|Business|Arts?|Performing|Media|Education|Knowledge|Research)\b)|Pacific|Pasifika|refugee|women|female|disabilit\w*|first in (their|the) family|rural (?:backgrounds?|areas?|communit(?:y|ies)|students?)|from (?:a )?rural|iwi|"
                   r"(?:son|daughter|child|children|descendant|dependant|dependent)s? of|employees? of|members? of)\b", re.I)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None  # on one line
    facts = {}
    for item in main.select("p.key-info__item"):
        t = item.select_one(".key-info__item-title")
        if t:
            label = (clean(t.get_text(" ", strip=True)) or "").lower()
            t.extract()
            facts[label] = clean(item.get_text(" ", strip=True)) or ""
    if not name or not facts:
        return None, page_text
    status_el = main.select_one(".scholarship-page__hero-remaining-days")
    status_text = clean(status_el.get_text(" ", strip=True)) if status_el else ""
    close_box = main.select_one(".scholarship-page__hero-closing-date")
    close_text = clean(" ".join(x.get_text(" ", strip=True) for x in close_box.find_all("span")[1:])) if close_box else ""
    closes = parse_date(close_text)
    elig_box = main.select_one(".scholarship-page__eligibility")
    elig = clean(" ".join(p.get_text(" ", strip=True) for p in elig_box.find_all(["p", "li"]))) if elig_box else None
    # the description: every paragraph outside the key details and eligibility (who it's for is often in the second)
    about = [clean(p.get_text(" ", strip=True)) for p in main.find_all("p") if len(p.get_text(strip=True)) > 60
             and not p.find_parent(class_=re.compile("eligibility|key-info"))]
    intro = clean(" ".join(about))[:1500] if about else None
    value = facts.get("value", "")
    level_text = facts.get("study level(s)", "")
    subjects = facts.get("subject area(s)", "")
    words = " ".join(x for x in [intro, elig] if x)
    line, lo, hi, cur = money_line(value, "NZD", dollar="NZD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    dom, intl = audience(words, "NZ")
    if re.search(r"\binternational students?\b", f"{name} {level_text}", re.I):
        dom, intl = False, True
    levels = sorted({LEVEL[k] for part in level_text.lower().split(",") for k in LEVEL if k == part.strip()} - {"language"}) \
        or sorted(set(levels_in(f"{name} {words}")) - {"language"})
    fields = ["any"] if not subjects or re.search(r"\b(all|any)\b", subjects, re.I) else (sorted(set(fields_in(subjects))) or [])
    status = None
    if not closes and re.search(r"not accepting", status_text, re.I):
        status = "closed"
    group = [x for x in re.split(r"(?<=[.;])\s+", words) if GROUP.search(x) and not re.search(r"prefer|priority|encouraged", x, re.I)][:1]
    regs = next((urllib.parse.urljoin(BASE, a["href"]) for a in main.find_all("a", href=True) if a["href"].lower().split("?")[0].endswith(".pdf")), None)
    automatic = bool(re.search(r"no application (is )?required|automatically considered|you do not need to apply", words, re.I))
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": close_text if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="NZ", institution=INSTITUTION, host_countries=["NZ"], levels=levels, fields=fields, domestic_only=dom, intl_eligible=intl,
        category=category_of(name), amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None, deadline=closes,
        deadlines=[{"date": closes, "label": "Closing date"}] if closes else [], status=status,
        application_mode="automatic" if automatic else "via_university", requirements=requirements_in(words),
        description=intro, eligibility=elig, language="en",
        details={k: v for k, v in {"status": status_text or None, "study_levels": level_text or None, "subject_areas": subjects or None,
                                   "regulations": regs, "restricted_to": clean(group[0])[:300] if group else None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=10)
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
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected = [], []
    for i, url in enumerate(urls[:limit] if limit else urls, 1):
        ref = url.rstrip("/").rsplit("/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a scholarship page (no key details)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 20 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

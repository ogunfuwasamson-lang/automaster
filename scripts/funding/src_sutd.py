"""The Singapore University of Technology and Design's study and bursary awards (www.sutd.edu.sg/admissions/undergraduate/
financing-options-and-aid/financial-aid/study-bursary-awards/<award>/) and its scholarship pages: every page in the site's
sitemap, read from its title, the academic years it covers, its opening line, eligibility (nationality, year, need),
benefits and terms. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_sutd.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, group_limit, money_line, nationalities_in,
                    norm_for_match, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "sutd"
BASE = "https://www.sutd.edu.sg"
INSTITUTION = "Singapore University of Technology and Design"
META = {"name": "SUTD's study and bursary awards and scholarships", "url": f"{BASE}/admissions/undergraduate/financing-options-and-aid/",
        "publisher": INSTITUTION, "source_type": "university", "country": "SG",
        "terms": "robots.txt has no rule for these pages; every bursary and scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.sutd\.edu\.sg/admissions/undergraduate/financing-options-and-aid/(financial-aid/study-bursary-awards|scholarships)/[^?#]+/?$")


def sections(body):
    """the text after each section heading (<h5> in expandable sections) up to the next one."""
    out = {}
    for h in body.find_all(["h2", "h3", "h4", "h5"]):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for el in h.find_all_next():
            if el.name in ("h2", "h3", "h4", "h5"):
                break
            if el.name in ("p", "li") and not el.find(["p", "li"]):
                parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    sec = sections(body)
    elig = sec.get("eligibility") or sec.get("eligibility criteria")
    if not name or not elig or re.search(r"^(study / bursary awards|scholarships|financial aid)$", name, re.I):
        return None, page_text
    benefits = sec.get("benefits of award") or sec.get("benefits") or sec.get("value") or ""
    lead = next((clean(p.get_text(" ", strip=True)) for p in body.find_all("p") if len(p.get_text(strip=True)) > 60), None)
    years = re.search(r"Academic Years? (20\d\d)(?: to (20\d\d))?", page_text)
    money_text = next((x for x in re.split(r"(?<=[.;])\s+", benefits) if re.search(r"(S\$|\$)\s?\d", x)), "")
    line, lo, hi, cur = money_line(without_thresholds(money_text.replace("S$", "SGD ")), "SGD", dollar="SGD") if money_text else (None, None, None, None)
    open_all = bool(re.search(r"any nationality|all nationalities|open to all", elig, re.I))
    # the first criterion names who can hold it: "Singapore Citizen or Singapore Permanent Resident;" (no "preference for")
    first = re.split(r";", elig, maxsplit=1)[0]
    citizens_only = bool(re.search(r"singapore citizens?|permanent residents?", first, re.I)) and not open_all and not re.search(r"prefer", first, re.I)
    dom, intl = (True, False) if citizens_only else (False, True) if open_all else (None, None)
    category = "bursary" if re.search(r"bursary|financial need", f"{name} {elig}", re.I) else category_of(name, default="") or "scholarship"
    evidence = {k: v for k, v in {"name": name, "amount": money_text if (lo or hi) else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="SG", institution=INSTITUTION, host_countries=["SG"], levels=["bachelor"],
        fields=sorted(set(fields_in(f"{name} {elig}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig}", "SG"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(money_text) if (lo or hi) else None,
        amount_note=benefits[:400] or None, application_mode="direct", requirements=requirements_in(elig), description=lead,
        eligibility=elig, language="en",
        details={k: v for k, v in {"academic_years": years.group(0) if years else None, "terms": sec.get("terms & conditions"),
                                   "restricted_to": group_limit(name, elig)}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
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
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected, names = [], [], set()
    for url in urls[:limit] if limit else urls:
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no eligibility; an index or guide)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

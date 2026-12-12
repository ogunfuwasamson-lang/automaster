"""Massey University's scholarship pages (www.massey.ac.nz/study/scholarships-and-awards/<award>/): every scholarship and
award in the site's sitemap, read from each page's overview (status, value, duration, number available, type of study,
application open and closing dates, eligibility restrictions) and its sections (what you'll be studying, eligibility
criteria, application checklist, selection considerations). robots.txt has no rule for these pages.
Usage: python3 -I src_massey.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, parse_date, period_in,
                    record, requirements_in, write)

SOURCE = "massey"
BASE = "https://www.massey.ac.nz"
INSTITUTION = "Massey University"
META = {"name": "Massey University's scholarships and awards", "url": f"{BASE}/study/scholarships-and-awards/", "publisher": INSTITUTION,
        "source_type": "university", "country": "NZ", "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.massey\.ac\.nz/study/scholarships-and-awards/[^/]+/$")
# eligibility restrictions that are about who the student is (not merit or subject)
GROUP = re.compile(r"\b(M[āa]ori(?!\s+(?:Visual|Studies|Language|Health|Development|Business|Arts?|Performing|Media|Education|Knowledge|Research)\b)|Pacific|Pasifika|refugee|women|female|disabilit\w*|first in (their|the) family|rural (?:backgrounds?|areas?|communit(?:y|ies)|students?)|from (?:a )?rural|"
                   r"(?:son|daughter|child|children|descendant|dependant|dependent)s? of|member of|employee of|iwi)\b", re.I)


def overview(main):
    out = {}
    for item in main.select("div.scholarship__overview-item"):
        b = item.find("strong")
        if not b:
            continue
        label = (clean(b.get_text(" ", strip=True)) or "").rstrip(":").lower()
        b.extract()
        lines = [clean(x) for x in item.get_text("\n", strip=True).split("\n") if clean(x)]
        out[label] = lines
    return out


def sections(main):
    out = {}
    for h in main.select("div.scholarship__main h2, div.scholarship__main h3"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        box = h.find_next_sibling("div") or h.parent
        out[title] = clean(box.get_text(" ", strip=True)) if box else None
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None  # on one line
    o = overview(main)
    if not name or not o:  # some pages give dates but no value
        return None, page_text
    intro = main.select_one("div.intro-text") or h1.find_next("p")  # the opening line sits in its own block, not always a <p>
    lead = clean(intro.get_text(" ", strip=True)) if intro else None
    status_el = main.select_one("span.scholarship__status")
    status_text = clean(status_el.get_text(" ", strip=True)) if status_el else ""
    secs = sections(main)
    value = " ".join(o.get("value", []))
    kind = " ".join(o.get("type of study", []))
    restrictions = o.get("eligibility restrictions", [])
    opens = parse_date(" ".join(o.get("applications open", [])))
    close_text = " ".join(o.get("closing date", []))
    closes = parse_date(close_text)
    elig = secs.get("eligibility criteria")
    words = " ".join(x for x in [lead, " ".join(restrictions), elig, secs.get("what you'll be studying")] if x)
    line, lo, hi, cur = money_line(value, "NZD", dollar="NZD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    dom, intl = audience(words, "NZ")
    if re.search(r"\b(new zealand citizens?|permanent residents?|domestic students?)\b", " ".join(restrictions), re.I):
        dom, intl = True, False
    if re.search(r"\binternational students?\b", " ".join(restrictions) + " " + name, re.I):
        dom, intl = False, True
    group = [r for r in restrictions if GROUP.search(r)]
    if not group:  # or said in the eligibility criteria or the opening line, as a requirement rather than a preference
        group = [x for x in re.split(r"(?<=[.;])\s+", " ".join(t for t in [elig, lead] if t))
                 if GROUP.search(x) and not re.search(r"prefer|priority|encouraged", x, re.I)][:1]
    levels = sorted(set(levels_in(kind)) - {"language"}) or sorted(set(levels_in(f"{name} {lead or ''}")) - {"language"})
    rolling = bool(re.search(r"open all year|ongoing|any time|anytime|rolling", f"{close_text} {status_text}", re.I))
    status = None
    if not closes and not rolling and re.search(r"closed", status_text, re.I):
        status = "closed"
    n = re.match(r"^\s*(?:up to\s+)?(\d{1,4})\b", " ".join(o.get("number available", [])))
    regs = next((urllib.parse.urljoin(BASE, a["href"]) for a in main.find_all("a", href=True) if a["href"].lower().split("?")[0].endswith(".pdf")), None)
    automatic = bool(re.search(r"no application (is )?required|automatically considered|you do not need to apply", words + " " + page_text[:3000], re.I))
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": close_text if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="NZ", institution=INSTITUTION, host_countries=["NZ"], levels=levels,
        fields=sorted(set(fields_in(" ".join([name, *restrictions, secs.get("what you'll be studying") or ""])))) or ["any"],
        domestic_only=dom, intl_eligible=intl, category=category_of(name), amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None, awards_count=int(n.group(1)) if n else None,
        opens_on=opens if opens and opens > TODAY.isoformat() else None, deadline=closes,
        deadlines=[{"date": closes, "label": "Closing date"}] if closes else [], rolling=rolling, status=status,
        application_mode="automatic" if automatic else "via_university", requirements=requirements_in(words),
        description=clean(" ".join(x for x in [lead, secs.get("what you'll be studying")] if x)) or None,
        eligibility=clean("; ".join(restrictions + ([elig] if elig else []))) or None, language="en",
        details={k: v for k, v in {"status": status_text or None, "duration": " ".join(o.get("duration", [])) or None,
                                   "number_available": " ".join(o.get("number available", [])) or None, "type_of_study": kind or None,
                                   "eligibility_restrictions": restrictions or None, "application_checklist": secs.get("application checklist"),
                                   "selection": secs.get("selection considerations"), "regulations": regs,
                                   "restricted_to": "; ".join(group)[:300] if group else None}.items() if v},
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
    print(f"sitemap: {len(urls)} award pages", flush=True)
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no overview)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 100 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

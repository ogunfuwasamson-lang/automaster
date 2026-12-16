"""Centennial College's (Toronto) scholarships and awards: every list page under
www.centennialcollege.ca/financial-aid/scholarships/ in the site's sitemap. Each list holds its awards as expandable
sections (the award's name on the button; inside, its value, number of awards, selection term or deadline, and terms).
A list says whether its awards need an application ("Application Scholarships and Awards") or are chosen by the college
from students' records (the academic scholarships). robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_centennial.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, money_line, norm_for_match,
                    parse_date, period_in, record, requirements_in, slugify, without_thresholds, write)

SOURCE = "centennial"
BASE = "https://www.centennialcollege.ca"
INSTITUTION = "Centennial College"
META = {"name": "Centennial College's scholarships and awards", "url": f"{BASE}/financial-aid/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt has no rule for these pages; every scholarship list page in the sitemap"}
PAGE = re.compile(r"^https://www\.centennialcollege\.ca/financial-aid/scholarships/[^?#]*$")
AWARD = re.compile(r"\b(bursar(y|ies)|scholarships?|awards?|prizes?|fund|grants?|medal)\b", re.I)
GROUP_CA = re.compile(r"\b(indigenous|first nations|métis|metis|inuit|aboriginal|women(?!['’]s)|female|black|refugees?|"
                      r"disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1") or s.find("h1")
    page_title = clean(h1.get_text(" ", strip=True)) if h1 else ""
    no_application = bool(re.search(r"do not require an? (online )?application|no application (is )?required|automatically considered", page_text, re.I))
    slug = url.split("/financial-aid/scholarships/", 1)[1].strip("/") or "scholarships"
    out = []
    for item in body.select('[data-accordion-component="AccordionItem"]'):
        head = item.select_one('[data-accordion-component="AccordionItemHeading"]')
        panel = item.select_one('[data-accordion-component="AccordionItemPanel"]')
        name = clean(re.sub(r"\s+", " ", head.get_text(" ", strip=True))) if head else None
        if not name or not panel or not AWARD.search(name) or re.search(r"^scholarships (totall?ing|over|under|of)\b", name, re.I) \
                or name.endswith("?") or re.match(r"^(how|what|when|who|why|can|do|does|will|are|is|where|faqs?)\b", name, re.I):
            continue
        facts = {}
        for li in panel.find_all("li"):
            st = li.find("strong")
            if st:
                k = (clean(st.get_text(" ", strip=True)) or "").rstrip(":").strip().lower()
                facts[k] = clean(li.get_text(" ", strip=True).replace(st.get_text(" ", strip=True), "", 1)) or ""
        terms = clean(" ".join(p.get_text(" ", strip=True) for p in panel.find_all("p"))) or ""
        value = facts.get("value") or ""
        line, lo, hi, cur = money_line(without_thresholds(value), "CAD", dollar="CAD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
        raw_deadline = facts.get("deadline") or facts.get("application deadline") or ""
        closes = parse_date(raw_deadline)
        dom, intl = audience(terms, "CA")
        if re.search(r"\binternational students?\b", f"{name} {page_title}", re.I):
            dom, intl = False, True
        category = category_of(name, default="") or "scholarship"
        evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
        out.append(record(
            SOURCE, f"{slug}#{slugify(name, 60)}", name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
            provider_type="university", provider_country="CA", institution=INSTITUTION, host_countries=["CA"],
            levels=["vocational", "bachelor"] if re.search(r"diploma|certificate", terms, re.I) else ["bachelor"],
            fields=sorted(set(fields_in(f"{name} {page_title} {terms}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
            category=category, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
            amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None, deadline=closes,
            deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
            application_mode="automatic" if no_application else "direct", requirements=requirements_in(terms),
            description=terms[:800] or None, eligibility=terms[:1500] or None, language="en",
            details={k: v for k, v in {"list": page_title or slug, "facts": facts or None, "number_of_awards": facts.get("number of awards"),
                                       "selection_term": facts.get("selection term"),
                                       "restricted_to": group_limit(name, terms, words=GROUP_CA)}.items() if v},
            evidence=evidence, review_state="auto_verified",
        ))
    return out, page_text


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
    print(f"sitemap: {len(urls)} list pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.split("/financial-aid/scholarships/", 1)[1]
        try:
            try:
                html = f.get(url, redirects=False)
            except HTTPError as e:  # the sitemap's address with a trailing slash redirects to the one without: one hop within the site
                if not (300 <= e.status < 400 and e.location and e.location.startswith(BASE + "/")):
                    raise
                url = e.location
                html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            found, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        for r in found:
            bad = check(r, page_text)
            key = (norm_for_match(r["name"]), r.get("amount_max"))
            if not bad and key in names:  # the same award on a term page and its list
                folded += 1
                continue
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
            if not bad:
                names.add(key)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} listed twice, folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

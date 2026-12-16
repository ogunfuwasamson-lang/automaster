"""Langara College's (Vancouver) bursaries, scholarships and awards: every list page under
langara.ca/financial-aid/all-bursaries-scholarships-awards/ in the site's sitemap. Each list gives an award as a paragraph
that opens with its name in bold ("<strong>Herman Itzinger Bursary</strong> is awarded to a student who ..."), under a
heading for its program. Bursaries are applied for through the college's bursary application each term (the list page
says when it opens). robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_langara.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, money_line, norm_for_match,
                    period_in, record, requirements_in, slugify, without_thresholds, write)

SOURCE = "langara"
BASE = "https://langara.ca"
INSTITUTION = "Langara College"
META = {"name": "Langara College's bursaries, scholarships and awards", "url": f"{BASE}/financial-aid/all-bursaries-scholarships-awards",
        "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt has no rule for these pages; every award list page in the sitemap"}
PAGE = re.compile(r"^https://langara\.ca/financial-aid/all-bursaries-scholarships-awards/[^?#]+$")
AWARD = re.compile(r"\b(bursar(y|ies)|scholarships?|awards?|prizes?|fund|grants?|endowment)\b", re.I)
GROUP_CA = re.compile(r"\b(indigenous|first nations|métis|metis|inuit|aboriginal|women(?!['’]s)|female|black|refugees?|"
                      r"disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)


def convert(url, html):
    """the awards on one list page."""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1") or s.find("h1")
    page_title = clean(h1.get_text(" ", strip=True)) if h1 else ""
    slug = url.split("/all-bursaries-scholarships-awards/", 1)[1].rstrip("/")
    out = []
    for p in body.find_all("p"):
        st = p.find("strong")
        if not st or p.contents and p.contents[0] is not st and clean(str(p.contents[0])) not in (None, ""):
            continue  # the name must open the paragraph
        name = clean(re.sub(r"\s+", " ", st.get_text(" ", strip=True)))
        if not name or not AWARD.search(name) or len(name) > 120:
            continue
        text = clean(p.get_text(" ", strip=True)) or ""
        terms = clean(text[len(st.get_text(" ", strip=True)):].strip()) or ""
        if len(terms) < 20:
            continue
        program = p.find_previous(["h2", "h3"])
        program = clean(program.get_text(" ", strip=True)) if program else None
        money_text = next((x for x in re.split(r"(?<=[.;])\s+", terms) if re.search(r"\$\s?\d", x)), "")
        line, lo, hi, cur = money_line(without_thresholds(money_text), "CAD", dollar="CAD") if money_text else (None, None, None, None)
        words = f"{name} {terms}"
        dom, intl = audience(terms, "CA")
        if re.search(r"canadian citizen|permanent resident", terms, re.I) and not intl:
            dom, intl = True, False
        category = category_of(name, default="") or "scholarship"
        limit = group_limit(name, terms, words=GROUP_CA)
        if slug.startswith("indigenous-specific-options"):  # the list itself is the limit
            limit = limit or "Indigenous students (on Langara's Indigenous-specific options list)"
            dom, intl = True, False
        evidence = {k: v for k, v in {"name": name, "amount": money_text if (lo or hi) else None}.items() if v}
        out.append(record(
            SOURCE, f"{slug}#{slugify(name, 60)}", name=name, url=url, apply_url=url, source_url=url,
            sponsor=None if slug.startswith("external-awards") else INSTITUTION,
            provider_type="university", provider_country="CA", institution=INSTITUTION, host_countries=["CA"], levels=["vocational", "bachelor"]
            if re.search(r"diploma|certificate", words, re.I) else ["bachelor"],
            fields=sorted(set(fields_in(f"{name} {program or ''} {terms}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
            category=category, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
            amount_period=period_in(money_text) if (lo or hi) else None, amount_note=(clean(money_text) or "")[:300] or None,
            application_mode="direct", requirements=requirements_in(terms), description=terms[:800], eligibility=terms[:1500],
            language="en",
            details={k: v for k, v in {"list": page_title or slug, "program": program,
                                       "need_based": bool(re.search(r"financial need", terms, re.I)) or None,
                                       "external": True if slug.startswith("external-awards") else None,
                                       "restricted_to": limit}.items() if v},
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
        ref = url.split("/all-bursaries-scholarships-awards/", 1)[1]
        try:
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
            if not bad and norm_for_match(r["name"]) in names:  # an award on two lists is kept once
                folded += 1
                continue
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
            if not bad:
                names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} on two lists, folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

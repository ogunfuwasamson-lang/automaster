"""The University of Technology Sydney's scholarships search (www.uts.edu.au/for-students/admissions-entry/scholarships/
scholarships-search/<award>): every scholarship, prize and research award page in the site's sitemap, read from its key
facts (value, duration, number of recipients, application open and close dates written day first, status) and its
overview, who is eligible, selection process, how to apply and other information sections. robots.txt has no rule for
these pages and sets no crawl-delay.
Usage: python3 -I src_uts.py [max_pages]
"""
import json
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "uts"
BASE = "https://www.uts.edu.au"
INSTITUTION = "University of Technology Sydney"
META = {"name": "The University of Technology Sydney's scholarships search", "url": f"{BASE}/for-students/admissions-entry/scholarships/scholarships-search",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.uts\.edu\.au/for-students/admissions-entry/scholarships/scholarships-search/[^/]+$")
# the page's own type code (in its analytics data): prizes for a subject's results, research scholarships
PRIZE_TYPES = {"LAWP", "SCIP", "ENGP", "DABP"}
RESEARCH_TYPES = {"HDRS", "RTPS"}
ATSI_ONLY = re.compile(r"\b(be|are|you must be|must be|applicants must be|open to|available to|only for|for|identify as)\s+(an?\s+)?(australian\s+)?"
                       r"(aboriginal|torres strait island(er)?|indigenous australian|first nations)\b", re.I)
# "permanent humanitarian visa" is in every list of who counts as domestic: "humanitarian" limits an award only by its name
GROUP = re.compile(r"\b(aboriginal|torres strait|indigenous|first nations|care leavers?|care[- ]experienced|estranged|asylum seekers?|refugees?|"
                   r"women|female|disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
ALTERNATIVES = re.compile(r"\b(one or more of the following|at least one of|any of the following|one of the following|under the following|"
                          r"demonstrate (financial )?disadvantage (either )?by|either by)\b", re.I)
REGIONAL = re.compile(r"\b(?:have\s+)?(?:lived|live|living|reside|resided|residing|residency|permanent home address)\s+(?:is\s+)?in\s+(?:an?\s+)?"
                      r"(?:rural|regional|remote)[^.;]{0,100}|\b(?:students?|applicants?)\s+from\s+(?:an?\s+)?(?:rural|regional|remote)\b[^.;]{0,80}", re.I)
NOT_HOME = re.compile(r"\bnot\s+(?:be\s+)?(?:an?\s+)?(?:australian|new zealand)\b", re.I)


def key_facts(main):
    """<h3 class="keyFacts__itemsWrapper--title">Label</h3><div>value</div>"""
    out = {}
    for h in main.select("h3.keyFacts__itemsWrapper--title"):
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        box = h.find_next_sibling("div")
        if label and label not in out:
            out[label] = (clean(box.get_text(" ", strip=True)) or "") if box else ""
    return out


def sections(main):
    """{heading: (text, [links])}: the text after each section heading up to the next one, list items ending in semicolons."""
    heads = main.select("div.wysiwyg-user-content-output > h3")
    out = {}
    for h in heads:
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts, links = [], []
        for el in h.find_all_next(["h3", "p", "li", "a"]):
            if el.name == "h3":
                break
            if el.name == "a":
                if el.get("href"):
                    links.append((clean(el.get_text(" ", strip=True)) or "", el["href"].strip()))
            elif not el.find(["p", "li"]):
                parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
        if title not in out:
            out[title] = (clean(" ".join(parts)) or "", links)
    return out


def limit_for(name, text, diversity):
    if diversity and re.search(r"first nations|indigenous", diversity, re.I):
        return f"Aboriginal and Torres Strait Islander students ({diversity})"
    if GROUP.search(name) or re.search(r"\bhumanitarian\b", name, re.I):
        return f"{name} (who it's for, from its name)"
    if ALTERNATIVES.search(text or ""):
        return None
    text = re.sub(r"\bor\s*;+\s*", "or ", text or "", flags=re.I)
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", text) if not re.search(r"\b(for example|e\.g\.|such as|prefer\w*|priority)\b", x, re.I)
                    and not re.search(r"\bor\b[^.;]{0,60}\b(indigenous|aboriginal|torres strait|refugee|women|female)\b|"
                                      r"\b(indigenous|aboriginal|torres strait|refugee)\b[^.;]{0,60}\bor\b", x, re.I))
    found = group_limit(name, kept, words=GROUP)
    if not found:
        m = REGIONAL.search(kept)
        found = clean(m.group(0))[:300] if m else None
    return found


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    m = re.search(r"dataLayer\.push\((\{.*?\})\);", html)
    try:
        data = json.loads(m.group(1)) if m else {}
    except ValueError:
        data = {}
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    kf = key_facts(main)
    if not name or not kf:
        return None, page_text
    sec = sections(main)
    overview = sec.get("overview", ("", []))[0]
    elig = sec.get("who is eligible", ("", []))[0]
    select = sec.get("selection process", ("", []))[0]
    how, how_links = sec.get("how to apply", ("", []))
    other = sec.get("other information", ("", []))[0]
    value = kf.get("value") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "AUD", dollar="AUD") if re.search(r"\$\s?\d", without_thresholds(value)) else (None, None, None, None)
    kind = str(data.get("scholarship_type") or "")
    diversity = data.get("scholarship_diversity") if data.get("scholarship_diversity") not in (None, "None", "") else None
    dom, intl = audience(elig, "AU")
    if NOT_HOME.search(elig):
        dom, intl = False, True
    if ATSI_ONLY.search(elig) or diversity or re.search(r"\b(aboriginal|torres strait|indigenous|first nations)\b", name, re.I):
        dom, intl = True, False
    raw_open = kf.get("application open") or kf.get("open") or ""
    raw_close = kf.get("application close") or kf.get("close") or ""
    opens, closes = parse_date(raw_open), parse_date(raw_close)
    status_word = (kf.get("status") or "").lower()
    words = " ".join(x for x in [overview, elig, select, how, other] if x)
    prize = kind in PRIZE_TYPES or bool(re.search(r"\bprize\b", name, re.I))
    automatic = prize and not re.search(r"\bapply\b|application", f"{select} {how}", re.I) or \
        bool(re.search(r"no application (is )?(required|needed)|automatically (be )?(considered|assessed|awarded)|you do not need to apply|"
                       r"awarded to the (student|candidate)s? (with|who achieves?) the highest", words, re.I))
    levels = sorted(set(levels_in(f"{name} {elig}")) - {"language", "school"})
    if kind in RESEARCH_TYPES and not levels:
        levels = ["phd"]
    category = "prize" if prize else category_of(name, default="") or category_of(f"{name} {value}")
    apply_link = None
    for text, href in how_links + sec.get("selection process", ("", []))[1]:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application", text, re.I) and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    contact = sec.get("contact us", ("", []))[0]
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(f"{contact} {other}") if EMAIL.fullmatch(e.rstrip("."))})[:3]
    subjects = kf.get("subjects")
    status = "closed" if status_word == "closed" else None
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_close if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {subjects or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(elig, "AU"), category=category, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None,
        opens_on=opens if opens and opens > TODAY.isoformat() else None, deadline=closes,
        deadlines=[{"date": closes, "label": "Applications close"}] if closes else [], status=status,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=overview[:800] or None,
        eligibility=elig or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": kf or None, "type_code": kind or None, "subjects": subjects, "selection_process": select or None,
                                   "how_to_apply": how or None, "other_information": other[:1000] or None, "site_status": kf.get("status"),
                                   "restricted_to": limit_for(name, elig, diversity)}.items() if v},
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
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rsplit("/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no key facts)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

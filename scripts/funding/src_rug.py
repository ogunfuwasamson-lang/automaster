"""The University of Groningen's scholarship database (www.rug.nl/education/scholarships/<award>): every page under that
path in the site's sitemap. A scholarship page lists its selection criteria (purposes = level of study, programmes,
countries of origin) and additional information (eligible candidates, grant information, provider, available positions,
deadline, application, a link to the provider's own page); the index and search pages under the same path have none of
that and are rejected. The sitemap's addresses redirect to the same address with ?lang=en, one hop within the site,
which is followed. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_rug.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "rug"
BASE = "https://www.rug.nl"
INSTITUTION = "University of Groningen"
META = {"name": "The University of Groningen's scholarship database", "url": f"{BASE}/education/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "NL",
        "terms": "robots.txt has no rule for these pages; every page under /education/scholarships/ in the sitemap"}
PAGE = re.compile(r"^https://www\.rug\.nl/education/scholarships/[^/?#]+/?$")
LEVEL = {"bachelor": "bachelor", "master": "master", "ph.d": "phd", "phd": "phd", "postdoctoral": "postdoc", "postdoc": "postdoc"}
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?"
DATE = re.compile(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTH},?\s+20\d\d\b|\b{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+20\d\d\b|\b\d{{1,2}}[./]\d{{1,2}}[./]20\d\d\b|\b20\d\d-\d\d-\d\d\b", re.I)
SKIP_COUNTRIES = re.compile(r"^(all|any|various|other|not specified)\b", re.I)


def parts_are_items(val):
    return bool(val.find("li"))


def facts(main):
    """label: value pairs of the page's attribute lists, the value as one line (list items joined) and as its parts."""
    out, parts = {}, {}
    for lab in main.select("span.rug-attributes__label"):
        k = (clean(lab.get_text(" ", strip=True)) or "").rstrip(":").lower()
        val = lab.find_next_sibling("span")
        if not k or val is None or k in out:
            continue
        lines = [clean(x.get_text(" ", strip=True)) for x in val.find_all(["li", "p"]) if not x.find(["li", "p"])] or [clean(val.get_text(" ", strip=True))]
        lines = [x for x in lines if x]
        out[k] = clean("; ".join(lines) if len(lines) > 1 and parts_are_items(val) else " ".join(lines)) or ""
        parts[k] = lines
    return out, parts


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f, parts = facts(body)
    if not name or not ({"purposes", "eligible candidates", "grant provider", "grant information"} & set(f)):
        return None, page_text
    purposes = f.get("purposes") or ""
    levels = sorted({v for k, v in LEVEL.items() if re.search(rf"\b{re.escape(k)}", purposes, re.I)}) or sorted(set(levels_in(f"{name} {purposes}")) - {"language", "vocational"})
    programmes = f.get("programmes") or ""
    elig = f.get("eligible candidates") or None
    info = f.get("grant information") or None
    provider = (f.get("grant provider") or "").strip() or None
    positions = f.get("available positions") or ""
    deadline_text = f.get("deadline") or ""
    how = f.get("application") or None
    link = next((a.get("href") for a in (body.find(string=re.compile(r"More information", re.I)) or body).find_all_next("a", href=True, limit=3)
                 if re.match(r"^https?://", a.get("href", "")) and "rug.nl" not in a["href"]), None)
    # the amount: the first line of the award's own words that states one
    text_lines = [x for k in ("grant information", "eligible candidates", "available positions", "application") for x in parts.get(k, [])]
    # past totals, averages and side costs are not the award's value
    history = re.compile(r"\b(distributed|(have|has) (been )?(awarded|granted)|since (19|20)\d\d|average|so far|transport\w*|insurance|visa)\b", re.I)
    cleaned = "\n".join(without_thresholds(x) for x in text_lines if not history.search(x))
    line, lo, hi, cur = money_line(cleaned, "EUR", dollar="USD") if re.search(r"[€$£]\s?\d|\d\s?(€|EUR|USD|GBP)", cleaned) else (None, None, None, None)
    codes_in_line = set(re.findall(r"\b(USD|EUR|GBP|AUD|CAD|NZD|CHF|SEK|DKK|NOK|JPY)\b", line or ""))
    if (lo or hi) and len(codes_in_line) == 1:  # "AUD $70,000", "50.000USD": the code the page names, not the symbol's usual one
        cur = codes_in_line.pop()
    m = DATE.search(deadline_text)
    closes = parse_date(m.group(0)) if m else None
    # who may apply, from the countries of origin the page lists
    origin = f.get("countries of origin") or ""
    codes, open_all = [], False
    if origin and not SKIP_COUNTRIES.match(origin):
        codes = [iso(re.sub(r"\s+", " ", c).strip()) for c in re.split(r"\s*[,;/]\s*|\s+and\s+", origin) if c.strip()]
        codes = sorted({c for c in codes if c})
        if len(codes) > 100:  # a list of nearly every country is "open to all", not a limit
            codes = []
            open_all = True
    nl_only = codes == ["NL"]
    nationalities = [c for c in codes if c != "NL"] if not nl_only else []
    dom, intl = audience(" ".join(x for x in [elig, info] if x), "NL")
    if nl_only:
        dom, intl = True, False
    elif codes or open_all or SKIP_COUNTRIES.match(origin or ""):
        dom, intl = False, True  # open to students from other countries (all, or the ones listed)
    automatic = False
    category = category_of(name, default="") or category_of(f"{name} {purposes} {info or ''}")
    if category in ("", "scholarship") and re.search(r"\bpostdoc", purposes, re.I) and not re.search(r"scholarship", name, re.I):
        category = "fellowship"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(" ".join(x for x in [elig, info, how, positions] if x)) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": line if (lo or hi) else None, "deadline": m.group(0) if closes else None}.items() if v}
    # a non-discrimination line and a bare fragment ("women 45", an age table) don't say who the award is for
    restricted = group_limit(name, re.sub(r"[^.;]*\bdiscriminat\w*[^.;]*[.;]?", " ", elig or "", flags=re.I))
    if restricted and len(restricted) < 16:
        restricted = None
    ref = url.split("?")[0].rstrip("/").rsplit("/", 1)[-1]
    return record(
        SOURCE, ref, name=name, url=url.split("?")[0], apply_url=link or url.split("?")[0], source_url=url.split("?")[0], sponsor=provider if provider and len(provider) < 150 else None,
        provider_type="foundation" if provider and re.search(r"foundation|fonds|trust|stiftung|saatio|society|association", provider, re.I) else "other",
        provider_country=None, institution=INSTITUTION, host_countries=["NL"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {programmes if not re.match(r'(all|various)', programmes, re.I) else ''}"))) or ["any"],
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(line) if (lo or hi) else None,
        amount_note=(clean(line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="direct", requirements=requirements_in(" ".join(x for x in [elig, info] if x)),
        description=(info or "")[:700] or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"selection_criteria": {x: f[x] for x in ("purposes", "programmes", "countries of origin") if f.get(x)},
                                   "available_positions": positions or None, "deadline_text": deadline_text or None,
                                   "how_to_apply": how, "restricted_to": restricted}.items() if v},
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
            try:
                html = f.get(url, redirects=False)
            except HTTPError as e:  # the sitemap's address redirects to the same page with ?lang=en: one hop within the site, never to another
                if not (300 <= e.status < 400 and e.location and e.location.startswith(BASE + "/")):
                    raise
                url = e.location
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a scholarship (an index or search page with no selection criteria)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": ["duplicate of another page's scholarship"]})
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

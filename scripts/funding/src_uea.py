"""The University of East Anglia's scholarships (www.uea.ac.uk/study/fees-and-funding/scholarships/<award>): every award page in
the site's sitemap, read from its scholarship facts (type of course, funding type, value, number available, start date, fee
status and other criteria, schools and subjects, nationality, application process) and its introduction. A page without
those facts is left out: most say the scholarship is not currently available, and some are empty. robots.txt has no rule
for these pages and sets no crawl-delay.
Usage: python3 -I src_uea.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "uea"
BASE = "https://www.uea.ac.uk"
INSTITUTION = "University of East Anglia"
META = {"name": "The University of East Anglia's scholarships", "url": f"{BASE}/study/fees-and-funding/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap that gives the award's facts"}
PAGE = re.compile(r"^https://www\.uea\.ac\.uk/study/fees-and-funding/scholarships/[^/?#]+$")
LEVEL = {"undergraduate": "bachelor", "postgraduate taught": "master", "pgce": "master", "mba": "master", "postgraduate research": "phd",
         "phd": "phd", "integrated masters": "master", "foundation year": "bachelor"}
DATE = r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)"
DEADLINE = re.compile(r"\b(?:deadline|closing date|closes?|apply by|applications? (?:close|must be (?:received|submitted))|submit(?:ted)? by|"
                      r"no later than)\b[^.]{0,80}?" + DATE, re.I)


# sports teams named by side ("football (men's and women's)") say nothing about who may apply
TEAMS = re.compile(r"\((?:men|women)['’]s(?:\s+(?:and|&)\s+(?:men|women)['’]s)?\)", re.I)


def countries_named(text):
    """nationalities_in, without reading a list item's "Be citizens of ..." as Belgium (BE)."""
    return nationalities_in(re.sub(r"\b([A-Z][a-z])(\s+(?:citizens?|nationals?)\b)", lambda m: m.group(1).lower() + m.group(2), text or ""), "GB")


def facts(main):
    """the template's blocks: an untitled introduction, then <h3|h4>Label</h4> with a list, a paragraph or rich text."""
    intro, out, links = [], {}, []
    for b in main.find_all(class_=re.compile(r"scholarships-template__details")):
        for a in b.find_all("a", href=True):
            links.append((clean(a.get_text(" ", strip=True)) or "", a["href"].strip()))
        h = b.find(["h3", "h4"])
        if not h:
            t = clean(b.get_text(" ", strip=True))
            if t:
                intro.append(t)
            continue
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        h.extract()
        items = [clean(li.get_text(" ", strip=True)) for li in b.find_all("li")]
        items = [x for x in items if x]
        if items:
            out[label] = "; ".join(items)
        else:
            paras = [clean(p.get_text(" ", strip=True)) for p in b.find_all("p")]
            paras = [x for x in paras if x]
            out[label] = " ".join(paras) if paras else (clean(b.get_text(" ", strip=True)) or "")
    return " ".join(intro), out, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    intro, f, links = facts(main)
    if not name or "type of course" not in f:
        return None, page_text
    value = f.get("total value") or f.get("total value range") or f.get("annual value") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", value) else (None, None, None, None)
    period = "per_year" if f.get("annual value") and not f.get("total value") else ("total" if f.get("total value") or f.get("total value range") else None)
    if (lo or hi) and re.search(r"per (year|annum)|a year|each year", value, re.I):
        period = "per_year"
    crit = f.get("criteria") or ""
    fees = {x.strip().lower() for x in crit.split(";")}
    if fees & {"uk fees", "international fees"}:
        intl = "international fees" in fees
        dom = "uk fees" in fees and not intl
    else:
        dom, intl = audience(f"{intro} {f.get('further criteria') or ''}", "GB")
    nat = [x.strip() for x in (f.get("applicant's nationality") or "").split(";") if x.strip()]
    codes = [iso(x) for x in nat]
    nationalities = sorted({c for c in codes if c and c != "GB"}) if nat and all(codes) else []
    # "For students from Bangladesh, India or Pakistan, please visit: ... Scholarship A": those students apply for another award
    elsewhere = " ".join(x for x in re.split(r"(?<=[.!?:])\s+", intro) if re.search(r"please (visit|see)\b", x, re.I))
    excluded = countries_named(elsewhere) if not nationalities else []
    if nat and all(c == "GB" for c in codes):
        dom, intl = True, False
    levels = sorted({LEVEL[x.strip().lower()] for x in (f.get("type of course") or "").split(";") if x.strip().lower() in LEVEL}) \
        or sorted(set(levels_in(f"{name} {intro}")) - {"language", "vocational", "school"})
    how = f.get("application process") or ""
    m = DEADLINE.search(f"{how} {intro}")
    closes = parse_date(m.group(1)) if m else None
    rolling = bool(re.search(r"rolling basis|on a rolling", f"{how} {intro}", re.I))
    automatic = bool(re.search(r"confirmed automatically|automatic(ally)? (award|considered|assessed|applied)|no (separate )?application (is )?(required|needed)|"
                               r"you do not need to apply|no need to apply|an automatic award", f"{how} {intro}", re.I))
    funding = (f.get("funding type") or "").lower()
    covers = (["tuition"] if "tuition" in funding else []) + (["stipend"] if "maintenance" in funding else [])
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"\bdiscount\b", f"{name} {value} {intro[:300]}", re.I):
        category = "tuition_discount"
    elif re.search(r"\bfee waiver\b", f"{name} {value}", re.I):
        category = "fee_waiver"
    elif re.search(r"\bloan\b", name, re.I):
        category = "loan"
    subjects = " ".join(x for x in [f.get("subject"), f.get("course"), f.get("courses")] if x and not re.fullmatch(r"any(\s+\w+\s+course)?", x.strip(), re.I))
    fields = sorted(set(fields_in(f"{name} {subjects}"))) or ["any"]
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", text, re.I) and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    elig = " ".join(x for x in [intro, f.get("further criteria"), crit] if x)
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": m.group(0) if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels, fields=fields,
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities, nationalities_excluded=excluded, category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=(period or period_in(value)) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], rolling=rolling and not closes,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(elig), description=intro[:600] or None,
        eligibility=elig[:2000] or None, language="en",
        details={k: v for k, v in {"facts": {k2: v2 for k2, v2 in f.items() if k2 not in ("terms and conditions", "related scholarships") and v2} or None,
                                   "number_available": f.get("number available per year"), "start": f.get("course start date"),
                                   "how_to_apply": how[:1500] or None, "restricted_to": group_limit(name, TEAMS.sub(" ", f"{intro} {f.get('further criteria') or ''}"))}.items() if v},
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
            why = "not currently available (the page says so)" if re.search(r"not currently available", page_text, re.I) else \
                "not an award page (no scholarship facts)"
            rejected.append({"source_ref": ref, "name": None, "problems": [why]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:  # the same award on two pages: one is kept
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

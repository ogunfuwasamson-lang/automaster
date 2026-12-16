"""Southern Cross University's scholarships (www.scu.edu.au/scholarships/<award>/): every scholarship page in the site's
sitemap, read from its quick facts (value, number available, course of study) and its application process, eligibility
and selection criteria sections. Guide and listing pages (no quick facts) are left out. robots.txt disallows the
all-scholarships listing, which is not read; it has no rule for the award pages and sets no crawl-delay.
Usage: python3 -I src_scu.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "scu"
BASE = "https://www.scu.edu.au"
INSTITUTION = "Southern Cross University"
META = {"name": "Southern Cross University's scholarships", "url": f"{BASE}/scholarships/", "publisher": INSTITUTION,
        "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for the award pages (the all-scholarships listing is disallowed and not read); every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.scu\.edu\.au/scholarships/(?!all-scholarships/)[^/]+/$")
# Australia's own Indigenous students: an award only for them is domestic, whatever else the page says
ATSI_ONLY = re.compile(r"\b(be|are|you must be|must be|applicants must be|open to|available to|only for|for|identify as)\s+(an?\s+)?(australian\s+)?"
                       r"(aboriginal|torres strait island(er)?|indigenous australian|first nations)\b", re.I)
GROUP = re.compile(r"\b(aboriginal|torres strait|indigenous|first nations|care leavers?|care[- ]experienced|estranged|asylum seekers?|refugees?|"
                   r"humanitarian visa holders? only|women|female|disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
PLACE = re.compile(r"\b(?:students?|applicants?|candidates?|residents?)\s+(?:from|living in|who live in|residing in|of)\s+(?:a\s+|the\s+)?"
                   r"(?:rural|regional|remote|[A-Z][\w'’-]+(?:\s+[A-Z][\w'’-]+){0,3}\s+(?:region|area|shire|council|local government area|LGA))\b[^.;]{0,80}"
                   r"|\b(?:be|is|are)\s+(?:a\s+)?(?:resident|residents|living|located)\s+(?:of|in|within)\s+(?:the\s+)?[A-Z][\w'’-]+(?:\s+[A-Z][\w'’-]+){0,3}[^.;]{0,60}"
                   r"|\breside\s+(?:with)?in\s+[^.;]{3,100}")
# "Not be an Australian or New Zealand citizen or permanent resident": names home students to shut them out
NOT_HOME = re.compile(r"\bnot\s+(?:be\s+)?(?:an?\s+)?(?:australian|new zealand)\b|\bstudy on a student visa\b", re.I)
# "a form of disadvantage under the following: ...": a group is one way in, not the only one; an example names no limit
ALTERNATIVES = re.compile(r"\b(a form of disadvantage|under the following|one or more of the following|at least one of|any of the following|"
                          r"one of the following)\b", re.I)
EXAMPLE = re.compile(r"\b(for example|e\.g\.|such as)\b", re.I)
CLOSE = re.compile(r"\b(?:applications?|application)\s+(?:will\s+)?(?:close|closes|closing)(?:\s+on)?:?\s+([^.]{4,40}?20\d\d)", re.I)
OPENS = re.compile(r"\bapplications?\s+open:?\s+(\d{1,2}\s+\w+\s+20\d\d)", re.I)


def limit_for(name, text):
    """who the award is limited to, from its name or a requirement sentence; None when a group is one of several ways in."""
    if GROUP.search(name):
        return group_limit(name, "", words=GROUP)
    if ALTERNATIVES.search(text or ""):
        return None
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", text or "") if not EXAMPLE.search(x))
    return group_limit(name, kept, words=GROUP)


def facts(main):
    """quick facts: <div class="icon-card"><h3>Label</h3><p>value</p><span>more</span></div>"""
    out = {}
    for card in main.select("div.icon-card"):
        t, x, more = card.select_one(".icon-card__title"), card.select_one(".icon-card__text"), card.select_one(".icon-card__source")
        label = (clean(t.get_text(" ", strip=True)) or "").lower() if t else ""
        if not label:
            continue
        value = " ".join(v for v in [clean(x.get_text(" ", strip=True)) if x else None, clean(more.get_text(" ", strip=True)) if more else None] if v)
        out.setdefault(label, value)
    return out


def accordion(main):
    """the page's accordion sections: {heading: text}, list items ending in semicolons, and the links in each."""
    out, links = {}, {}
    for h in main.select("h3.accordion-header"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        body = h.find_next_sibling("div")
        if not body or title in out:
            continue
        parts = [x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in body.find_all(["p", "li"]) if not x.find(["p", "li"])]
        out[title] = clean(" ".join(parts)) or clean(body.get_text(" ", strip=True)) or ""
        links[title] = [(clean(a.get_text(" ", strip=True)) or "", a["href"].strip()) for a in body.find_all("a", href=True)]
    return out, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(main)
    if not name or "value" not in f:
        return None, page_text
    sec, links = accordion(main)
    lead = next((clean(p.get_text(" ", strip=True)) for p in h1.find_all_next("p") if len(p.get_text(strip=True)) > 60), None)
    process = sec.get("application process") or ""
    elig = sec.get("eligibility criteria") or ""
    select = sec.get("selection criteria") or ""
    value = f.get("value") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "AUD", dollar="AUD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    words = " ".join(x for x in [lead, elig, select, f.get("course of study")] if x)
    dom, intl = audience(f"{elig} {f.get('course of study') or ''}", "AU")
    if NOT_HOME.search(elig):
        dom, intl = False, True
    if dom is None and re.search(r"\binternational students?\b", f"{name} {lead or ''}", re.I):
        dom, intl = False, True
    if ATSI_ONLY.search(words) or re.search(r"\b(indigenous|aboriginal|torres strait|first nations)\b", name, re.I):
        dom, intl = True, False
    limit = limit_for(name, elig)
    if not limit:
        m = PLACE.search(elig)
        limit = clean(m.group(0))[:300] if m and not re.search(r"prefer|priority", m.group(0), re.I) else None
    m = CLOSE.search(process)
    raw_close = m.group(1) if m else None
    closes = parse_date(raw_close) if raw_close else None
    m = OPENS.search(process)
    opens = parse_date(m.group(1)) if m else None
    rolling = bool(re.search(r"until (the )?(position|places?|funds?|scholarships?) (is |are |have been )?(filled|allocated)|open all year|ongoing", process, re.I))
    shut = bool(re.search(r"not currently open|no longer (open|offered|available)|applications? (are |is )?(now )?closed", process, re.I))
    automatic = bool(re.search(r"no application (is )?required|do not have to apply|don't have to apply|automatically (considered|assessed|awarded)", process, re.I))
    levels = sorted(set(levels_in(f"{name} {f.get('course of study') or ''} {elig}")) - {"language", "vocational", "school"})
    apply_link = None
    for text, href in links.get("application process", []):
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", text, re.I) and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(process) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    category = category_of(name, default="") or category_of(f"{name} {value}")
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_close if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {f.get('course of study') or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(elig, "AU"), category=category, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None,
        opens_on=opens if opens and opens > TODAY.isoformat() else None, deadline=closes,
        deadlines=[{"date": closes, "label": "Applications close"}] if closes else [], rolling=rolling,
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=lead, eligibility=elig or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f or None, "number_available": f.get("number available"), "course_of_study": f.get("course of study"),
                                   "how_to_apply": process or None, "selection_criteria": select or None, "restricted_to": limit}.items() if v},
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no quick facts)"]})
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

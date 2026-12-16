"""Cranfield University's funding opportunities (www.cranfield.ac.uk/funding/funding-opportunities/<award>): every award page
in the site's sitemap, read from its "At a glance" box (funding value, who may apply by fee region, deadline, funding
provider) and its sections (what it covers, who can apply, applicable courses, how to apply, further information). Many are
bursaries from companies and professional bodies for Cranfield's master's courses; some are PhD studentships and loans.
Cranfield teaches only postgraduates, so an award whose page names no level is marked for master's and PhD study. A page
that redirects to the funding search (a withdrawn award) is left out. robots.txt has no rule for these pages and sets no
crawl-delay.
Usage: python3 -I src_cranfield.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "cranfield"
BASE = "https://www.cranfield.ac.uk"
INSTITUTION = "Cranfield University"
META = {"name": "Cranfield University's funding opportunities", "url": f"{BASE}/funding",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every funding-opportunity page in the sitemap"}
PAGE = re.compile(r"^https://www\.cranfield\.ac\.uk/funding/funding-opportunities/[^/?#]+$")
GOVERNMENT = re.compile(r"student finance|commission|british council|ministry|government|department for|ukri|research council|"
                        r"\b(epsrc|esrc|nerc|bbsrc|ahrc|mrc|stfc)\b|embassy|chevening|great scholarships|royal commission|armed forces|defence", re.I)
FOUNDATION = re.compile(r"foundation|trust|charit|fund\b|society|institut|association|royal academy|worshipful|livery|guild", re.I)
DEADLINE = re.compile(r"\b(?:deadline|closing date|closes?|apply by|applications? (?:close|must be (?:received|submitted)))\b[^.]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)
COMPANY = re.compile(r"\b(ltd|limited|plc|inc|llp|group|airbus|bae|rolls-royce|thales|leonardo|boeing|shell|bp|siemens|arup|"
                     r"mott macdonald|jacobs|atkins|qinetiq|mbda|babcock|gkn|unilever|nestl|tesco|sainsbury|bank)\b", re.I)


def countries_named(text):
    """nationalities_in, without reading a list item's "Be citizens of ..." as Belgium (BE)."""
    return nationalities_in(re.sub(r"\b([A-Z][a-z])(\s+(?:citizens?|nationals?)\b)", lambda m: m.group(1).lower() + m.group(2), text or ""), "GB")


def provider_type(funder):
    if not funder or re.fullmatch(r"cranfield university(\s*\(.*\))?", funder.strip(), re.I):
        return "university"
    if re.search(r"bank\b", funder, re.I) and not re.search(r"foundation|trust", funder, re.I):
        return "bank"
    if GOVERNMENT.search(funder):
        return "government"
    if FOUNDATION.search(funder):
        return "foundation"
    if COMPANY.search(funder):
        return "company"
    return "other"


def snapshot(main):
    """the "At a glance" box: <li><span>Label</span>value</li>."""
    out = {}
    for li in main.select("ul.snapshot > li"):
        sp = li.find("span")
        if not sp:
            continue
        label = (clean(sp.get_text(" ", strip=True)) or "").lower()
        sp.extract()
        out[label] = clean(li.get_text(" ", strip=True)) or ""
    return out


def sections(main):
    """the page's rich-text sections, by heading (or anchor), list items ending in semicolons."""
    out, links = {}, []
    for box in main.select("div.sc-richtext-container"):
        h = box.find(["h2", "h3"])
        title = (clean(h.get_text(" ", strip=True)) or "").lower() if h else (box.get("id") or "").lower()
        if h:
            h.extract()
        for a in box.find_all("a", href=True):
            links.append((clean(a.get_text(" ", strip=True)) or "", a["href"].strip()))
        parts = [x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in box.find_all(["p", "li"]) if not x.find(["p", "li"])]
        text = clean(" ".join(parts)) or clean(box.get_text(" ", strip=True))
        if text:
            out[title] = f"{out[title]} {text}" if title in out else text
    return out, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    snap = snapshot(main)
    if not name or (not snap and re.search(r"find your country", page_text, re.I)):  # an overview of awards that have their own pages
        return None, page_text
    sec, links = sections(main)
    if not snap:  # an older page without the "At a glance" box: the facts come from its text
        body = " ".join(sec.values()) or page_text
        sentence = next((x for x in re.split(r"(?<=[.!?])\s+", body) if re.search(r"[£$€]\s?\d|\d\s?%", x)
                         and re.search(r"discount|scholarship|bursary|award|grant|worth|offers?|value|support of", x, re.I)), "")
        m = DEADLINE.search(body)
        snap = {"funding value": sentence, "deadline": m.group(0) if m else ""}
        if not sec:
            sec = {"who can apply": body}
    covers_text = sec.get("what it covers") or ""
    who = sec.get("who can apply") or sec.get("eligibility") or ""
    courses = sec.get("applicable courses") or ""
    how = sec.get("how to apply") or ""
    further = sec.get("further information") or sec.get("howtoregister") or ""
    value = snap.get("funding value") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", value) else (None, None, None, None)
    region = snap.get("suitable for applicants from") or ""
    regions = {x.strip().lower() for x in re.split(r",|\band\b", region) if x.strip()}
    countries = [iso(x) for x in regions if x not in {"uk", "home", "eu", "rest of world", "international", "overseas"}]
    region_codes = sorted({c for c in countries if c and c != "GB"}) if countries and all(countries) else []
    if regions and (regions <= {"uk", "home", "eu", "rest of world", "international", "overseas"} or region_codes):
        intl = bool(regions & {"eu", "rest of world", "international", "overseas"}) or bool(region_codes)
        dom = regions <= {"uk", "home"}
    else:  # a region the box names in other words ("Punjab"): what the page says
        dom, intl = audience(" ".join(sec.values()), "GB")
    raw_deadline = snap.get("deadline") or ""
    closes = parse_date(raw_deadline)
    if closes and closes < "2020-01-01":
        closes = None
    rolling = bool(re.search(r"on\s?going|rolling|open all year|any time", raw_deadline, re.I))
    funder = snap.get("funding provider(s)") or snap.get("funding provider") or ""
    words = " ".join(x for x in [covers_text, who, how, further] if x)
    text_for_level = f"{name} {covers_text} {who} {courses}"
    levels = set()
    if re.search(r"\bph\.?d\b|doctora|research degree|studentship|\bmphil\b|\bmres\b", f"{name} {who} {covers_text}", re.I):
        levels.add("phd")
    if re.search(r"\b(msc|mba|ma|mres|mdes|meng|llm|master'?s?|masters|postgraduate taught)\b", text_for_level.replace("’", "'"), re.I):
        levels.add("master")
    if not levels:
        levels = set(levels_in(text_for_level)) - {"language", "vocational", "school", "bachelor"}
    if re.search(r"\bph\.?d\b|doctora", name, re.I) and not re.search(r"\b(msc|mba|master)", name, re.I):
        levels.discard("master")
    if not levels:  # Cranfield teaches only postgraduates
        levels = {"master", "phd"}
    category = category_of(name, default="")
    if re.search(r"studentship", name, re.I) or (levels == {"phd"} and re.search(r"stipend", f"{value} {covers_text}", re.I)):
        category = "studentship"
    elif re.search(r"\bloan\b", name, re.I):
        category = "loan"
    elif re.search(r"\bdiscount\b", f"{name} {value}", re.I):
        category = "tuition_discount"
    elif re.search(r"\bfee waiver\b", f"{name} {value}", re.I):
        category = "fee_waiver"
    category = category or category_of(f"{name} {value} {covers_text}")
    covers = []
    if re.search(r"tuition", f"{value} {covers_text}", re.I):
        covers.append("tuition")
    if re.search(r"living|stipend|maintenance|subsistence", f"{value} {covers_text}", re.I):
        covers.append("stipend")
    if re.search(r"\btravel\b|flights?|airfare", f"{value} {covers_text}", re.I):
        covers.append("travel")
    automatic = bool(re.search(r"no need to apply|automatically (be )?(considered|assessed|awarded|applied)|you do not need to apply|"
                               r"no (separate )?application (is )?(required|needed)", words, re.I))
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", text, re.I) and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    nationalities = region_codes or countries_named(f"{name}. {who}")
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=funder or INSTITUTION,
        provider_type=provider_type(funder), provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=sorted(levels),
        fields=sorted(set(fields_in(f"{name} {courses}"))) or ["any"], domestic_only=dom, intl_eligible=intl, nationalities=nationalities,
        category=category, covers=covers, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None, deadline=closes,
        deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], rolling=rolling and not closes,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=(covers_text or who)[:600] or None,
        eligibility=who or None, language="en",
        details={k: v for k, v in {"at_a_glance": snap, "applicable_courses": courses[:2000] or None, "how_to_apply": how[:1500] or None,
                                   "further_information": further[:1500] or None, "restricted_to": group_limit(name, who)}.items() if v},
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
    print(f"sitemap: {len(urls)} funding pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rsplit("/", 1)[-1]
        try:
            try:
                html = f.get(url, redirects=False)
            except HTTPError as e:  # one hop within the site; the funding search on search.cranfield.ac.uk means the award was withdrawn
                if not (300 <= e.status < 400 and e.location and e.location.startswith(BASE + "/")):
                    raise
                html = f.get(e.location, redirects=False)
        except (HTTPError, Blocked) as e:
            moved = isinstance(e, HTTPError) and e.location and "search.cranfield.ac.uk" in e.location
            rejected.append({"source_ref": ref, "name": None, "problems": ["withdrawn (redirects to the funding search)" if moved else str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no 'At a glance' box)"]})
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

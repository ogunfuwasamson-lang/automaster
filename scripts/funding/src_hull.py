"""The University of Hull's scholarships and awards (www.hull.ac.uk/study/<undergraduate|postgraduate-taught|
postgraduate-research>/fees-and-funding/scholarships-and-awards/<award>): every award page in the site's sitemap, read from
its summary ("What you'll get", "Who's it for?", "Who's eligible?"), "About this award", eligibility, deadline and how to
apply. The pages stream most of their text into hidden blocks after the main content, so the whole page is read. An award
listed under several study levels is kept once, with every level it is listed under. robots.txt has no rule for these
pages and sets no crawl-delay.
Usage: python3 -I src_hull.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "hull"
BASE = "https://www.hull.ac.uk"
INSTITUTION = "University of Hull"
META = {"name": "The University of Hull's scholarships and awards", "url": f"{BASE}/study/undergraduate/fees-and-funding/scholarships-and-awards",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages and no crawl-delay; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.hull\.ac\.uk/study/(undergraduate|postgraduate-taught|postgraduate-research)/fees-and-funding/"
                  r"scholarships-and-awards/[^/?#]+$")
LEVEL = {"undergraduate": "bachelor", "postgraduate-taught": "master", "postgraduate-research": "phd"}
SKIP = {"need some further guidance? we're here to help.", "all you need to know about student finance", "a student city that won't break the bank",
        "money worries? we can help.", "worried about money? we can help.", "find out more", "contact us"}
DEADLINE = re.compile(r"\b(?:deadline|closing date|close[sd]? on|apply by|applications? (?:close|must be (?:received|submitted) by))\b[^.]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)
ALTERNATIVES = re.compile(r"\b(one or more|at least one|any one|any|one) of (these|the following)( criteria| conditions| groups)?\b", re.I)
STATUTORY = re.compile(r"^(childcare grant|parents'? learning allowance|adult dependants'? grant|disabled students'? allowances?)$", re.I)
SANCTUARY = re.compile(r"\bsanctuary\b|\basylum\b|\brefugees?\b", re.I)


def facts(s):
    """the summary slides: <h4>Label</h4> then a block with the value."""
    out = {}
    for slide in s.select('div[aria-roledescription="slide"]'):
        h = slide.find("h4")
        if not h:
            continue
        label = (clean(h.get_text(" ", strip=True)) or "").lower().rstrip("?").replace("what you will get", "what you'll get")
        label = {"who is it for": "who's it for", "what you'll get": "what you'll get", "who's eligible": "who's eligible"}.get(label, label)
        box = h.parent.find_next_sibling()
        if box is not None and label:
            out[label] = clean(box.get_text(" ", strip=True)) or ""
    return out


def sections(s):
    """the text under each h2 across the main content and the streamed blocks, list items ending in semicolons; and the
    list items of each section, to read a list of countries."""
    out, items, links = {}, {}, []
    for h in s.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        if title in SKIP:
            continue
        parts, lis = [], []
        for el in h.find_all_next():
            if el.name == "h2":
                break
            if el.name in ("p", "li") and not el.find(["p", "li"]):
                t = el.get_text(" ", strip=True)
                parts.append(t + (";" if el.name == "li" else ""))
                if el.name == "li":
                    lis.append(clean(t) or "")
            elif el.name == "a" and el.get("href"):
                links.append((clean(el.get_text(" ", strip=True)) or "", el["href"].strip()))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title], items[title] = text, lis
    return out, items, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "svg"]):
        t.decompose()
    for t in s.select("header, footer, nav"):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    main = s.find("main") or body
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(s)
    sec, items, links = sections(s)
    if not name or not (f or "eligibility" in sec):
        return None, page_text
    lead = next((clean(p.get_text(" ", strip=True)) for p in h1.find_all_next("p", limit=3) if len(p.get_text(strip=True)) > 30), None)
    about = sec.get("about this award") or sec.get("about this bursary")
    elig = sec.get("eligibility")
    how = sec.get("how to apply")
    get = f.get("what you'll get") or sec.get("what you'll receive") or ""
    value_text = get or about or ""
    m = re.search(r"[£$€]\s?\d[\d,]*(?:\.\d\d)?(?:\s*(?:-|–|to)\s*[£$€]?\s?\d[\d,]*)?[^.;]{0,60}", value_text)
    value = clean(m.group(0)) if m else ""
    line, lo, hi, cur = money_line(without_thresholds(value), "GBP", dollar="USD") if value else (None, None, None, None)
    words = " ".join(x for x in [lead, about, elig, how, sec.get("deadline")] if x)
    # a list of countries under the eligibility ("nationals of the following countries: Algeria; Bangladesh; ...")
    countries = [iso(x) for x in items.get("eligibility", []) if x]
    listed = [c for c in countries if c]
    codes = sorted(set(listed) - {"GB"}) if len(listed) >= 2 and len(listed) >= 0.8 * len(countries) else []
    if not codes:  # "1 x Bangladeshi student ...; 1 x Turkish student ..."
        codes = sorted({c for t in (x for v in items.values() for x in v) for m2 in [re.match(r"^\d+\s*x\s+([A-Z][a-z]+)\s+students?\b", t)]
                        if m2 for c in [iso(m2.group(1))] if c} - {"GB"})
    if not codes and about:  # "offering 2 scholarships to students in Bangladesh and Turkey"
        m2 = re.search(r"\bto students in ((?:the )?[A-Z][\w'’-]+(?: [A-Z][\w'’-]+)?(?:(?:,| and| or) (?:the )?[A-Z][\w'’-]+(?: [A-Z][\w'’-]+)?)*)", about)
        parts = [iso(re.sub(r"^the ", "", x.strip())) for x in re.split(r",| and | or ", m2.group(1))] if m2 else []
        codes = sorted(set(parts) - {"GB"}) if parts and all(parts) else []
    if not codes:
        codes = nationalities_in(f"{name}. {lead or ''} {elig or ''} {f.get('who' + chr(39) + 's eligible') or ''}", "GB")
    who = f"{f.get(chr(119) + 'ho' + chr(39) + 's it for') or ''} {f.get('who' + chr(39) + 's eligible') or ''}"
    if codes:
        dom, intl = False, True
    elif re.search(r"\binternational\b|\boverseas\b", who, re.I):
        dom, intl = False, True
    elif re.search(r"\bhome\b|\buk\b|\bengland\b|\bhumber\b|\blocal\b", who, re.I):
        dom, intl = True, False
    else:
        dom, intl = audience(words, "GB")
    level = LEVEL[url.split("/study/", 1)[-1].split("/", 1)[0]]
    levels = [level]
    m = DEADLINE.search(" ".join(x for x in [sec.get("deadline"), how, elig, about] if x) or "")
    closes = parse_date(m.group(1)) if m else None
    deadline_quote = m.group(1) if m else None
    shut = bool(re.search(r"(applications?|this (scheme|award|scholarship)) (are|is|has) (now )?closed|no longer (open|accepting)", words, re.I))
    automatic = bool(re.search(r"no need to( apply)?!?|applied automatically|automatically (be )?(applied|awarded|considered|assessed)|"
                               r"you do not need to apply|no (separate )?application (is )?(required|needed)", f"{how or ''} {get}", re.I))
    category = category_of(name, default="") or category_of(f"{name} {get}")
    if re.search(r"\bDTP\b|doctoral training|studentship", name, re.I):
        category = "studentship"
    elif re.search(r"\b(discount|reduction)\b", f"{name} {get}", re.I) and not re.search(r"\bgrant\b|stipend", get, re.I):
        category = "tuition_discount"
    elif re.search(r"\bfee waiver\b", f"{name} {get}", re.I) and not re.search(r"\bgrant\b|stipend|allowance", get, re.I):
        category = "fee_waiver"
    covers = []
    if re.search(r"full tuition|tuition fees? (paid|covered)|fee waiver", get, re.I):
        covers.append("tuition")
    if re.search(r"stipend|living|maintenance", get, re.I):
        covers.append("stipend")
    limit_text = elig or ""
    limit = None
    if re.search(r"\b(lgbtq\+?|black)\b", name, re.I):
        limit = f"{name} (who it's for, from its name)"
    elif SANCTUARY.search(name) or SANCTUARY.search(f.get("who's eligible") or ""):
        limit = f"{name} (for people seeking sanctuary in the UK)"
    elif re.search(r"\bcommonwealth\b", name, re.I):
        limit = "citizens of the Commonwealth countries the scheme names"
    else:
        limit = group_limit(name, "" if ALTERNATIVES.search(limit_text) else limit_text)
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", text, re.I) and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": deadline_quote if closes else None}.items() if v}
    statutory = bool(STATUTORY.search(name))  # Student Finance England's own grants, which Hull describes for its students
    if statutory:
        category = "grant"
    return record(
        SOURCE, url.split("/study/", 1)[-1].replace("/fees-and-funding/scholarships-and-awards", ""), name=name, url=url, apply_url=apply_link or url,
        source_url=url, sponsor="Student Finance England" if statutory else INSTITUTION, provider_type="government" if statutory else "university",
        provider_country="GB", institution=None if statutory else INSTITUTION, host_countries=["GB"],
        levels=levels, fields=sorted(set(fields_in(name))) or ["any"], domestic_only=dom, intl_eligible=intl, nationalities=codes,
        category=category, covers=covers, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value_text) if (lo or hi) else None, amount_note=get or value or None, deadline=closes,
        deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], status="closed" if shut and not (closes and closes >= "2026-12-13") else None,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=lead or about, eligibility=elig,
        contact_emails=emails, language="en",
        details={k: v for k, v in {"summary": f or None, "about": about, "how_to_apply": how, "restricted_to": limit}.items() if v},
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
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected, by_name, folded = [], [], {}, 0
    for url in urls[:limit] if limit else urls:
        ref = url.split("/study/", 1)[-1].replace("/fees-and-funding/scholarships-and-awards", "")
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no summary or eligibility)"]})
            continue
        bad = check(r, page_text)
        if bad:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
            continue
        key = norm_for_match(r["name"])
        if key in by_name:  # the same award listed under another study level: one record, every level
            kept = by_name[key]
            kept["levels"] = sorted(set(kept["levels"]) | set(r["levels"]))
            kept["details"].setdefault("also_listed_at", []).append(r["url"])
            folded += 1
            continue
        by_name[key] = r
        records.append(r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} pages for other study levels folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Heriot-Watt University's scholarships, bursaries and discounts, at its Edinburgh/UK, Dubai and Malaysia campuses
(www.hw.ac.uk/study/fees-and-funding/scholarships-and-bursaries/<award>, /dubai/study/fees-and-funding/scholarships-and-
discounts/<award>, /malaysia/study/fees-and-funding/scholarships/<page>): every award page in the site's sitemap, read from
its facts list (award value, campus, fee status, level, delivery mode, status, opening and closing dates, school, number of
awards), its overview, eligibility and how to apply. The Malaysia campus describes most of its awards several to a page,
in collapsed panels; those pages are left out and only its single-award page (the national PTPTN loan) is read.
robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_hw.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "hw"
BASE = "https://www.hw.ac.uk"
INSTITUTION = "Heriot-Watt University"
META = {"name": "Heriot-Watt University's scholarships, bursaries and discounts (UK, Dubai and Malaysia campuses)",
        "url": f"{BASE}/study/fees-and-funding/scholarships-and-bursaries", "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages and no crawl-delay; every single-award page in the sitemap"}
PAGE = re.compile(r"^https://www\.hw\.ac\.uk/(?:(?:dubai/)?study/fees-and-funding/scholarships-and-(?:bursaries|discounts)|"
                  r"malaysia/study/fees-and-funding/scholarships)/(?!scholarship-case-studies)[^/?#]+$")
LEVEL = {"undergraduate": ["bachelor"], "postgraduate taught": ["master"], "research": ["phd"], "postgraduate research": ["phd"]}
NAV = {"popular links", "information links", "related programmes", "related content", "links", "contact", "related documents", "share",
       "browse our scholarships and bursaries", "celebrating our students' success stories"}
EU27 = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT",
        "RO", "SE", "SI", "SK"]
GCC = ["AE", "BH", "KW", "OM", "QA", "SA"]
ALTERNATIVES = re.compile(r"\b(one or more|at least one|any one|any|one) of (these|the following)( criteria| conditions| groups)?\b", re.I)
SANCTUARY = re.compile(r"\bsanctuary\b|\basylum\b|\brefugees?\b", re.I)
UAE_HOME = re.compile(r"\bUAE nationals?\b|\bUAE residents?\b|\bresidents? of the UAE\b|\bEmirati\b", re.I)


def facts(s):
    """the facts list: <div data-term="Label"><dt>Label</dt><dd>value</dd></div>."""
    out = {}
    for box in s.select("div[data-term]"):
        dt, dd = box.find("dt"), box.find("dd")
        if dt and dd:
            out[(clean(dt.get_text(" ", strip=True)) or "").lower()] = clean(dd.get("data-value") or dd.get_text(" ", strip=True)) or ""
    return out


def sections(main):
    """the text under each content heading (h2/h3/h4), list items ending in semicolons, and the links in them."""
    out, links = {}, []
    heads = [h for h in main.find_all(["h2", "h3"]) if (clean(h.get_text(" ", strip=True)) or "").lower() not in NAV]
    for h in heads:
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for el in h.find_all_next():
            if el.name in ("h2", "h3"):
                break
            if el.name in ("p", "li", "td") and not el.find(["p", "li"]):
                parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
            elif el.name == "a" and el.get("href"):
                links.append((clean(el.get_text(" ", strip=True)) or "", el["href"].strip()))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out, links


def money(value, currency):
    """(line, min, max, currency) for 'AED12,000', 'RM 15,000', '£4,000'; nothing for percentages or words."""
    v = re.sub(r"\bAED\s*(?=\d)", "AED ", value or "")
    v = re.sub(r"\bRM\s*(?=\d)", "MYR ", v)
    if not re.search(r"[£$€]\s?\d|\b(AED|MYR) \d", v):
        return None, None, None, None
    return money_line(without_thresholds(v), currency, dollar="USD")


def ptptn_amounts(s):
    """the national loan's yearly allocation table (RM): (low, high, the high figure as written)."""
    nums = []
    for td in s.find_all("td"):
        t = clean(td.get_text(" ", strip=True)) or ""
        if re.fullmatch(r"\d{1,2},\d{3}", t):
            nums.append((int(t.replace(",", "")), t))
    if not nums:
        return None, None, None
    return min(nums)[0], max(nums)[0], max(nums)[1]


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(main)
    malaysia = "/malaysia/" in url
    if not name:
        return None, page_text
    if not f and not (malaysia and not main.select('[class*="accordionItem"], [data-radix-collection-item]')):
        return None, page_text  # an index, or several awards on one page
    sec, links = sections(main)
    lead = next((clean(p.get_text(" ", strip=True)) for p in h1.find_all_next("p", limit=3) if len(p.get_text(strip=True)) > 30), None)
    overview = sec.get("overview")
    elig = sec.get("eligibility") or sec.get("eligibility criteria") or sec.get("loan eligibility requirements")
    how = sec.get("how to apply")
    campus = (f.get("campus") or "").lower()
    host = ["AE"] if "/dubai/" in url or campus == "dubai" else ["MY"] if malaysia or campus == "malaysia" else ["GB"]
    currency = {"AE": "AED", "MY": "MYR"}.get(host[0], "GBP")
    value = f.get("award value") or ""
    line, lo, hi, cur = money(value, currency)
    words = " ".join(x for x in [lead, overview, elig, how] if x)
    amount_quote = value if (lo or hi) else None
    category = None
    if malaysia and not f:  # the PTPTN national loan page
        lo, hi, amount_quote = ptptn_amounts(s)
        cur = "MYR" if hi else None
        value = f"RM {lo:,} to RM {hi:,} a year, by field and parents' income" if hi else ""
        category = "loan" if re.search(r"\bloan\b", page_text, re.I) else None
    fee = f.get("fee status") or ""
    codes = []
    if fee:
        intl = bool(re.search(r"international", fee, re.I))
        dom = not intl and bool(re.search(r"\buk\b|scotland|england|wales|ireland", fee, re.I))
        if intl and not re.search(r"non-eu|\buk\b|scotland|england", fee, re.I) and re.search(r"international \(eu\)", fee, re.I):
            codes = EU27  # EU fee status only
    elif host == ["AE"] and UAE_HOME.search(words):
        dom, intl = True, False
    elif host == ["MY"] and re.search(r"\bMalaysian (citizens?|nationals?|nationality)\b", words):
        dom, intl = True, False
    else:
        dom, intl = audience(words, host[0])
        if host != ["GB"] and dom is None:  # the overseas campuses take students of every nationality unless a page says otherwise
            dom, intl = False, True
    if not codes:
        codes = nationalities_in(f"{name}. {lead or ''} {elig or ''}", host[0])
    if re.search(r"\bGCC\b", name):
        codes = GCC
    if codes:
        dom, intl = False, True
    levels = sorted({x for part in re.split(r",\s*", (f.get("level") or "").lower()) for k, v in LEVEL.items() if part.strip() == k for x in v}) \
        or sorted(set(levels_in(f"{name} {lead or ''}")) - {"language", "vocational"})
    if malaysia and not f and re.search(r"undergraduate", elig or "", re.I):
        levels = ["bachelor"]
    raw_deadline = f.get("closing date") or ""
    closes = parse_date(raw_deadline)
    opens = parse_date(f.get("opening date") or "")
    # "Closed" before its opening date means not open yet: the dates say so
    shut = (f.get("status") or "").lower() == "closed" and not (opens and opens > TODAY.isoformat())
    automatic = bool(re.search(r"no need to apply|automatically (be )?(applied|awarded|considered|assessed)|you do not need to apply|"
                               r"no (separate )?application (is )?(required|needed)|will be applied automatically", words, re.I))
    if not category:
        category = category_of(name, default="") or category_of(f"{name} {value}")
        if re.search(r"\b(discount|reduction|abatement)\b", f"{name} {value}", re.I):
            category = "tuition_discount"
        elif re.search(r"remission of fees|fee waiver", f"{name} {value}", re.I):
            category = "fee_waiver"
        elif re.search(r"studentship", name, re.I):
            category = "studentship"
    who = elig or lead or ""  # the eligibility, not the overview's purpose ("the challenges faced by women in gymnastics")
    limit = group_limit(name, "" if ALTERNATIVES.search(who) else who)
    if not limit and re.search(r"\bELCAS\b|enhanced learning credits|armed forces|service (personnel|leavers)", f"{name} {who}", re.I):
        limit = "serving and former members of the UK armed forces (ELCAS)"
    if not limit and SANCTUARY.search(name):
        limit = f"{name} (for people seeking sanctuary, from its name)"
    if not limit and re.search(r"famil(y|ies) of staff|staff scholarships?|\bstaff\b.*\b(discount|remission)", name, re.I):
        limit = f"{name} (for Heriot-Watt staff and their families, from its name)"
    if not limit and re.search(r"\bcorporate companies\b", name, re.I):
        limit = f"{name} (for employees of partner companies, from its name)"
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", text, re.I) and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": amount_quote if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    ptptn = malaysia and not f
    return record(
        SOURCE, url.split("/fees-and-funding/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url,
        sponsor="Perbadanan Tabung Pendidikan Tinggi Nasional (PTPTN)" if ptptn else INSTITUTION,
        provider_type="government" if ptptn else "university", provider_country=host[0] if ptptn else "GB", institution=INSTITUTION,
        host_countries=host, levels=levels, fields=sorted(set(fields_in(f"{name} {f.get('school') or ''}"))) or ["any"],
        domestic_only=dom, intl_eligible=intl, nationalities=codes, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=("per_year" if ptptn else period_in(value)) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, opens_on=opens, deadlines=[{"date": closes, "label": "Closing date"}] if closes else [],
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=lead or overview, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f or None, "campus": f.get("campus") or {"AE": "Dubai", "MY": "Malaysia"}.get(host[0]),
                                   "number_of_awards": f.get("no. awards"), "school": f.get("school"), "how_to_apply": how,
                                   "restricted_to": limit}.items() if v},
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
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.split("/fees-and-funding/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (several awards on one page, or an index)"]})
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

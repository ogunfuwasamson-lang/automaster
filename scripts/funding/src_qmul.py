"""Queen Mary University of London's scholarships (www.qmul.ac.uk/scholarships/items/<award>.html): every award page in the
site's sitemap, read from its "About the award" facts (level, course, country or region, value, number of awards, deadline)
and the text under "More information". robots.txt has no rule for these pages and asks for 1 second between requests.
Usage: python3 -I src_qmul.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "qmul"
BASE = "https://www.qmul.ac.uk"
INSTITUTION = "Queen Mary University of London"
META = {"name": "Queen Mary University of London's scholarships", "url": f"{BASE}/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages and a crawl-delay of 1 second; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.qmul\.ac\.uk/scholarships/items/(?!index\.html)[^/]+\.html$")
LEVEL = {"masters": ["master"], "master's": ["master"], "undergraduate": ["bachelor"], "phd": ["phd"], "foundation": ["bachelor"],
         "postgraduate": ["master"], "postgraduate research": ["phd"], "postgraduate taught": ["master"]}
NAV = {"global main menu", "section navigation", "footer navigation", "contact the university"}
HOME = re.compile(r"^(home|uk|united kingdom|england|home \(uk\)|uk students?)$", re.I)
OPEN = re.compile(r"^(all|any|all countries|overseas|international|non[- ]eu|eu|eu and international|home, overseas|home and overseas|worldwide)$", re.I)


def facts(prose):
    """<h2>About the award</h2><p><strong>Label: </strong>value<br/>...</p>"""
    h = next((x for x in prose.find_all("h2") if "about the award" in x.get_text().lower()), None)
    out = {}
    if not h:
        return out
    p = h.find_next("p")
    for st in p.find_all("strong") if p else []:
        label = (clean(st.get_text(" ", strip=True)) or "").rstrip(":").strip().lower()
        parts = []
        for sib in st.next_siblings:
            if getattr(sib, "name", None) == "strong":
                break
            parts.append(sib.get_text(" ", strip=True) if hasattr(sib, "get_text") else str(sib))
        if label:
            out[label] = clean(" ".join(parts)) or ""
    return out


def body_sections(main):
    """the text under each content heading after "About the award", list items ending in semicolons."""
    out, links = {}, []
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        if title in NAV or "about the award" in title:
            continue
        parts = []
        for sib in h.find_all_next():
            if sib.name == "h2":
                break
            if sib.name in ("p", "li") and not sib.find(["p", "li"]):
                parts.append(sib.get_text(" ", strip=True) + (";" if sib.name == "li" else ""))
            if sib.name == "a" and sib.get("href"):
                links.append((clean(sib.get_text(" ", strip=True)) or "", sib["href"].strip()))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(main)
    if not name or not f:
        return None, page_text
    sec, links = body_sections(main)
    more = " ".join(v for v in sec.values())
    value = f.get("value") or ""
    money = without_thresholds(value)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", money) else (None, None, None, None)
    region = f.get("country/region") or f.get("country") or ""
    parts = [x.strip() for x in re.split(r",\s*|\s+and\s+|/", region) if x.strip()]
    codes = [iso(x) for x in parts]
    if parts and all(codes) and not all(HOME.match(x) for x in parts):
        nationalities = sorted({c for c in codes if c != "GB"})
        dom, intl = (False, True) if nationalities else (True, False)
    else:
        nationalities = nationalities_in(f"{name}. {more}", "GB")
        if region and all(HOME.match(x) for x in parts):
            dom, intl = True, False
        elif region and (OPEN.match(region.strip()) or re.search(r"overseas|international|non[- ]eu", region, re.I)):
            dom, intl = False, True
        else:
            dom, intl = audience(more, "GB")
    levels = sorted({x for part in re.split(r",\s*|\s+and\s+", (f.get("level") or "").lower()) for k, v in LEVEL.items()
                     if part.strip().replace("’", "'") == k for x in v}) or sorted(set(levels_in(name)) - {"language", "vocational"})
    raw_deadline = f.get("deadline") or ""
    closes = parse_date(raw_deadline)
    rolling = bool(re.search(r"rolling", raw_deadline, re.I))
    shut = bool(re.search(r"(applications?|scholarships?) (are|is) (now )?closed|no longer (open|accepting)", raw_deadline, re.I))
    words = f"{raw_deadline} {more}"
    automatic = bool(re.search(r"no need to apply|automatically (be )?(applied|awarded|considered|assessed)|you do not need to apply|"
                               r"no (separate )?application (is )?(required|needed)", words, re.I))
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"\b(discount|reduction|fee waiver)\b", f"{name} {value}", re.I):
        category = "tuition_discount" if not re.search(r"waiver", f"{name} {value}", re.I) else "fee_waiver"
    elif re.search(r"studentship", name, re.I):
        category = "studentship"
    covers = []
    if re.search(r"tuition|fees?\b", value, re.I) and re.search(r"full|cover", value, re.I):
        covers.append("tuition")
    if re.search(r"stipend|maintenance|living", value, re.I):
        covers.append("stipend")
    if re.search(r"airfare|flight|travel", value, re.I):
        covers.append("travel")
    if re.search(r"\bvisa\b", value, re.I):
        covers.append("visa")
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application (form|portal)|online portal", text, re.I) and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(more) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1].removesuffix(".html"), name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {f.get('course') or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities, category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], rolling=rolling,
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(more),
        description=(sec.get("more information") or more)[:600] or None, eligibility=sec.get("eligibility") or sec.get("who is eligible to apply for this scholarship?")
        or (sec.get("more information") or "")[:1500] or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f, "number_of_awards": f.get("no. of awards"), "course": f.get("course"),
                                   "country_or_region": region or None, "restricted_to": group_limit(name, more)}.items() if v},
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
        ref = url.rsplit("/", 1)[-1].removesuffix(".html")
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no 'About the award')"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:  # the site publishes many awards twice ("x" and "x-1"): one is kept
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

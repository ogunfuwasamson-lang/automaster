"""The University of Stirling's scholarships (www.stir.ac.uk/scholarships/<faculty>/<award>/): every award page in the
site's sitemap, read from its "Key facts" (fee status, country or region, level, number of awards, value, deadline), its
eligibility and how to apply. The faculty and level index pages list awards without facts of their own and are left out.
robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_stir.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "stir"
BASE = "https://www.stir.ac.uk"
INSTITUTION = "University of Stirling"
META = {"name": "The University of Stirling's scholarships", "url": f"{BASE}/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages and no crawl-delay; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.stir\.ac\.uk/scholarships/[^?#]+/$")
LEVEL = {"undergraduate": ["bachelor"], "postgraduate (taught)": ["master"], "postgraduate (research)": ["phd"], "access courses": ["bachelor"]}
HOME = {"england", "wales", "scotland", "northern ireland", "ni", "united kingdom", "uk", "republic of ireland", "roi", "uk and roi"}
OPEN = {"all international", "all nationalities", "all fee statuses"}
EU27 = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT",
        "RO", "SE", "SI", "SK"]
AFRICA = ["AO", "BF", "BI", "BJ", "BW", "CD", "CF", "CG", "CI", "CM", "CV", "DJ", "DZ", "EG", "ER", "ET", "GA", "GH", "GM", "GN", "GQ", "GW", "KE",
          "KM", "LR", "LS", "LY", "MA", "MG", "ML", "MR", "MU", "MW", "MZ", "NA", "NE", "NG", "RW", "SC", "SD", "SL", "SN", "SO", "SS", "ST", "SZ",
          "TD", "TG", "TN", "TZ", "UG", "ZA", "ZM", "ZW"]
ALTERNATIVES = re.compile(r"\b(one or more|at least one|any one|any|one) of (these|the following)( criteria| conditions| groups)?\b", re.I)
SANCTUARY = re.compile(r"\bsanctuary\b|\basylum\b|\brefugees?\b", re.I)
ABROAD = re.compile(r"\bstudy\b[^.]{0,80}\bin the (United States|USA)\b", re.I)
FACULTY = {"arts-humanities": "arts humanities", "business": "business", "health-sciences-and-sport": "health sport",
           "natural-sciences": "natural sciences"}


def facts(s):
    """the key facts: <h3>Label</h3><div class="text-sm">value</div> in the keyfacts sections."""
    out = {}
    for h in s.select('section[aria-label^="Scholarship keyfacts"] h3'):
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        value = h.find_next_sibling()
        if label and value is not None:
            out[label] = clean(value.get_text(" ", strip=True)) or ""
    return out


def sections(s):
    """each content block's text by its heading ("" for the block with none), list items ending in semicolons."""
    out = {}
    for box in s.select("div.c-wysiwyg-content"):
        cell = box.parent
        h = cell.find("h2") if cell else None
        title = (clean(h.get_text(" ", strip=True)) or "").lower() if h else ""
        if title in ("key facts", "what next?", "contact us"):
            continue
        parts = [x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in box.find_all(["p", "li", "td"]) if not x.find(["p", "li"])]
        text = clean(" ".join(parts))
        if text:
            out[title] = f"{out[title]} {text}" if title in out else text
    return out


def region_codes(region):
    """(nationality codes, open to everyone, home only) from the 'Your country/region' fact."""
    parts = [p.strip() for p in re.split(r",\s*", region or "") if p.strip()]
    low = [p.lower() for p in parts]
    if not parts or any(p in OPEN for p in low):
        return [], True, False
    if all(p in HOME for p in low):
        return [], False, True
    codes, unknown = set(), False
    for p, lp in zip(parts, low):
        if lp in HOME:
            continue
        if lp == "all eu":
            codes.update(EU27)
        elif lp == "all africa":
            codes.update(AFRICA)
        else:
            c = iso(p)
            if c:
                codes.add(c)
            else:
                unknown = True
    if unknown or any(p in HOME for p in low):  # "ROI and Europe", or home nations alongside other countries: no limit read
        return [], True, False
    return sorted(codes - {"GB"}), False, False


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    body = s.body or s
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(s)
    page_text = clean(body.get_text(" ", strip=True)) or ""
    if not name or not f:
        return None, page_text
    lead = h1.find_next("p")
    lead = clean(lead.get_text(" ", strip=True)) if lead else None
    sec = sections(s)
    elig = sec.get("eligibility and availability")
    how = sec.get("how to apply")
    intro = sec.get("")
    value = f.get("value of awards") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", value) else (None, None, None, None)
    fee = (f.get("fee status") or "").lower()
    region = f.get("your country/region") or ""
    codes, open_region, home_region = region_codes(region)
    commonwealth = bool(re.search(r"commonwealth", region, re.I))
    if fee:
        intl = bool(re.search(r"international|all fee statuses", fee))
        dom = not intl and bool(re.search(r"england|wales|scotland|ireland|\bni\b|\buk\b", fee))
    else:
        dom, intl = audience(" ".join(x for x in [lead, elig] if x), "GB")
    if home_region and not intl:
        dom = True
    if codes:
        dom, intl = False, True
    words = " ".join(x for x in [lead, intro, elig, how] if x)
    if not codes and not commonwealth:
        codes = nationalities_in(f"{name}. {lead or ''} {elig or ''}", "GB")
    levels = sorted({x for part in re.split(r",\s*", (f.get("level") or "").lower()) for k, v in LEVEL.items() if part.strip() == k for x in v}) \
        or sorted(set(levels_in(f"{name} {lead or ''}")) - {"language", "vocational"})
    if re.search(r"\bdoctoral\b|\bphd\b", name, re.I) and "phd" not in levels:
        levels = sorted(set(levels) - {"master"} | {"phd"})
    raw_deadline = f.get("deadline") or ""
    closes = parse_date(raw_deadline)
    shut = bool(re.search(r"has passed|now closed|applications? (are|is) closed", raw_deadline, re.I))
    automatic = bool(re.search(r"automatically awarded|awarded automatically|automatically (be )?(identified|considered|assessed|applied)|"
                               r"no (separate )?application (is )?(required|needed)|you do not need to apply|no need to apply", f"{raw_deadline} {how or ''}", re.I))
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"\b(discount|reduction)\b", value, re.I):
        category = "tuition_discount"
    elif re.search(r"\bfee wai?ver\b", value, re.I) and not re.search(r"stipend|living|flights", value, re.I):
        category = "fee_waiver"
    elif re.search(r"studentship|doctoral (landscape )?award", name, re.I):
        category = "studentship"
    covers = []
    if re.search(r"tuition|fees?\b", value, re.I) and re.search(r"full|cover|home fees|tuition fees\s*(\+|plus)", value, re.I):
        covers.append("tuition")
    if re.search(r"stipend|living", value, re.I):
        covers.append("stipend")
    if re.search(r"flights?|travel", value, re.I):
        covers.append("travel")
    who = " ".join(x for x in [lead, elig] if x)
    # "fulfil one or more of these criteria: care-experienced; ...": a group is one way in, not the only one
    limit = group_limit(name, "" if ALTERNATIVES.search(who) else who)
    if not limit and SANCTUARY.search(name):
        limit = f"{name} (for people seeking sanctuary, from its name)"
    if not limit and commonwealth:
        limit = f"Commonwealth countries ({region})"
    host, institution, sponsor = ["GB"], INSTITUTION, INSTITUTION
    if ABROAD.search(lead or ""):  # an award for Stirling's own students to study in the United States
        host, institution, sponsor = ["US"], None, re.sub(r"\s+Scholarships?$", "", name)
        codes, dom, intl = (codes or ["GB"]), False, True
    faculty = url.split("/scholarships/", 1)[-1].split("/", 1)[0]
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").split("/scholarships/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=sponsor,
        provider_type="university" if institution else "foundation", provider_country="GB" if institution else "US", institution=institution,
        host_countries=host, levels=levels,
        fields=sorted(set(fields_in(f"{name} {FACULTY.get(faculty, '')}"))) or ["any"], domestic_only=dom, intl_eligible=intl, nationalities=codes,
        category=category, covers=covers, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None, deadline=closes,
        deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], status="closed" if shut else None,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=lead or intro,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f, "number_of_awards": f.get("number of awards"), "country_or_region": region or None,
                                   "how_to_apply": how, "restricted_to": limit}.items() if v},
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
        ref = url.rstrip("/").split("/scholarships/", 1)[-1] or "index"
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (an index without key facts)"]})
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

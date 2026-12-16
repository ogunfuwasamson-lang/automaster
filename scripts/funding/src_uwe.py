"""UWE Bristol's scholarships and bursaries (www.uwe.ac.uk/courses/funding/scholarships-and-bursaries/<award>):
every award page in the site's sitemap, read from its lead line, its titled sections (about, eligibility, award value,
key dates, how to apply) and the sentence that names the closing date. Partner schemes that have their own sources
(Chevening, Commonwealth, GREAT, Fulbright) are left out with that reason. robots.txt has no rule for these pages and
sets no crawl-delay.
Usage: python3 -I src_uwe.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, GROUP_WORDS, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "uwe"
BASE = "https://www.uwe.ac.uk"
INSTITUTION = "UWE Bristol"
META = {"name": "UWE Bristol's scholarships and bursaries", "url": f"{BASE}/courses/funding/scholarships-and-bursaries/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.uwe\.ac\.uk/courses/funding/scholarships-and-bursaries/[^/?#]+/?$")
PARTNER = re.compile(r"\b(chevening|commonwealth|great scholarships?|fulbright)\b", re.I)
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"
DATE = rf"\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTH},?\s+20\d\d"
DEADLINE = re.compile(rf"\b(?:deadline|closing date|closes?|closed|apply by|submitted by|no later than|before|by or before|receive entries)\b[^.;]{{0,80}}?({DATE})", re.I)


def sections(main):
    out = {}
    for h in main.find_all(["h2", "h3"]):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            items = sib.find_all("li")
            parts.append(" ".join(x.get_text(" ", strip=True) + ";" for x in items) if items else sib.get_text(" ", strip=True))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def table_facts(main):
    """label | value rows ("Study level", "Award values", "Nationalities accepted", "Eligible applicants must") some pages use."""
    out = {}
    for tr in main.find_all("tr"):
        cells = tr.find_all(["td", "th"], recursive=False)
        if len(cells) == 2:
            k = (clean(cells[0].get_text(" ", strip=True)) or "").lower()
            items = cells[1].find_all("li")
            v = clean(" ".join(x.get_text(" ", strip=True) + ";" for x in items) if items else cells[1].get_text(" ", strip=True))
            if k and v and k not in out:
                out[k] = v
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    sec = sections(body)
    for k, v in table_facts(body).items():
        sec.setdefault(k, v)
    content = "\n".join(x.get_text("\n", strip=True) for x in body.select("section.o-container")) or body.get_text("\n", strip=True)
    if not name or not sec:
        return None, page_text
    desc = body.select_one("p.header__desc")
    lead = clean(desc.get_text(" ", strip=True)) if desc else None
    about = next((v for k, v in sec.items() if k.startswith("about")), None)
    elig = next((v for k, v in sec.items() if "eligib" in k), None)
    how = next((v for k, v in sec.items() if "how to apply" in k), None)
    values = [v for k, v in sec.items() if re.search(r"value|amount|what you|financial", k)]
    nation = sec.get("nationalities accepted") or ""
    dates = " ".join(v for k, v in sec.items() if re.search(r"deadline|key dates|closing|dates", k))
    level_text = next((v for k, v in sec.items() if "study level" in k), "")
    words = " ".join(x for x in [lead, about, *values, elig, how, sec.get("applications"), sec.get("key dates")] if x)
    # the award's value: the sentence of its value sections, else of the lead and about text, that names an amount
    cands = [x for x in values] + [x for l in [lead or "", *content.split("\n")] for x in re.split(r"(?<=[.!?])\s+", l)]
    value_line = next((c for c in cands if re.search(r"[£]\s?\d", without_thresholds(c))), "") or ""
    value_line = re.split(r"(?<=\.)\s(?=[A-Z])", value_line)[0] if len(value_line) > 400 else value_line
    share = next((v for v in values if re.search(r"\b\d{1,3}\s?%", v) and len(v) < 120), "")  # "50% tuition fees"
    pct_words = f"{share} {lead or ''} {about or ''}"
    money = without_thresholds(value_line)
    line, lo, hi, cur = money_line(money, "GBP") if re.search(r"£\s?\d", money) else (None, None, None, None)
    m = DEADLINE.search(" ".join(x for x in [dates, how, sec.get("applications"), about, lead] if x) or words) or DEADLINE.search(page_text)
    if not m and dates:  # a section titled "Deadline for application" holds just the date
        m = re.search(rf"({DATE})", dates) if re.search(r"deadline|clos", " ".join(k for k in sec if re.search(r"deadline|closing", k)), re.I) else None
    closes = parse_date(m.group(1)) if m else None
    fee_text = " ".join(x for x in [lead, elig, about, nation] if x)
    dom, intl = audience(fee_text, "GB")
    if dom is None and intl is None:
        dom, intl = audience(words, "GB")
    if intl is None and dom is None and re.search(r"classed as home|\bhome (UK )?(fee )?(status|students?|fee payers?|undergraduate)|\bUK (undergraduate|postgraduate) students?",
                                                   content, re.I) and not re.search(r"overseas|international|\bEU\b", content, re.I):
        dom, intl = True, False
    if intl is None and re.search(r"international (and EU )?(students|fee payer)|overseas", fee_text, re.I) and not re.search(r"\bhome\b", fee_text, re.I):
        dom, intl = False, True
    first = re.sub(r"\bPG\b", "postgraduate", f"{name} {level_text}")
    levels = sorted(set(levels_in(first) or levels_in(f"{lead or ''} {about or ''} {elig or ''}")) - {"language", "vocational"})
    automatic = bool(re.search(r"no (separate )?application (is )?(required|needed)|automatically (be )?(considered|assessed|awarded)|"
                               r"you (don't|do not) need to apply|no need to apply", words, re.I))
    category = category_of(name, default="") or category_of(f"{name} {lead or ''}")
    if (re.search(r"\bfee (reduction|discount)|discount on|\d\s?% (tuition )?(fee )?(discount|off)\b|\d\s?% off", f"{value_line} {pct_words}", re.I)
            and category in ("scholarship", "bursary")):
        category = "tuition_discount"
    # an award for one group; "care leavers, estranged students or carers" is three ways in, and a conditional line on an eligibility list is not a limit
    restricted = group_limit(name, lead or "") or group_limit(name, elig or "")
    if restricted and re.match(r"If you (were|are|have)\b", restricted):  # a conditional line ("If you were registered as estranged...") is not a limit
        restricted = None
    if restricted and re.search(r"\bor\b", restricted) and len({m.group(0).lower() for m in GROUP_WORDS.finditer(restricted)}) > 1:
        restricted = None
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    ev_deadline = m.group(1) if closes else None
    evidence = {k: v for k, v in {"name": name, "amount": value_line if (lo or hi) else None, "deadline": ev_deadline}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {elig or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {lead or ''} {elig or ''}", "GB"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value_line) if (lo or hi) else None,
        amount_note=(clean(value_line or share) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=" ".join(x for x in [lead, about] if x)[:700] or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"how_to_apply": (how or "")[:1500] or None,
                                   "restricted_to": restricted}.items() if v},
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
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            html = f.get(url, redirects=False)
        except HTTPError as e:  # one hop within the site, never to another
            if not (300 <= e.status < 400 and e.location and e.location.startswith(BASE + "/")):
                rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
                continue
            try:
                url = e.location
                html = f.get(url, redirects=False)
            except (HTTPError, Blocked) as e2:
                rejected.append({"source_ref": ref, "name": None, "problems": [str(e2)]})
                continue
        except Blocked as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no sections)"]})
            continue
        if PARTNER.search(r["name"]) or PARTNER.search(ref.replace("-", " ")):
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": ["a partner scheme collected from its own source"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

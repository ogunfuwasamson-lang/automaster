"""Solent University's scholarships and bursaries (www.solent.ac.uk/finance/scholarships-and-bursaries/<award>): every award
page in the site's sitemap, read from its facts (study level, funding type, student location, deadline) and its text (the
amount, who is eligible, how to apply). The page that lists all awards is not one. robots.txt has no rule for these pages and
sets no crawl-delay.
Usage: python3 -I src_solent.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "solent"
BASE = "https://www.solent.ac.uk"
INSTITUTION = "Solent University"
META = {"name": "Solent University's scholarships and bursaries", "url": f"{BASE}/finance/scholarships-and-bursaries",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.solent\.ac\.uk/finance/scholarships-and-bursaries/[^/?#]+/?$")
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "foundation": "bachelor", "research": "phd", "phd": "phd"}
# groups an award's own name can limit it to, beyond the common ones
NAME_GROUPS = re.compile(r"\b(carers?|parents?|students? of colour|gypsy|roma|travellers?|showm[ae]n|boaters?|foyer|apprentices?)\b", re.I)


def facts(body):
    """<p>Label:<strong>value</strong></p>"""
    out = {}
    for p in body.find_all("p"):
        st = p.find("strong")
        if not st:
            continue
        k = (clean(p.get_text(" ", strip=True).replace(st.get_text(" ", strip=True), "", 1)) or "").rstrip(":").lower()
        if k in ("study level", "funding type", "student location", "deadline") and k not in out:
            out[k] = clean(st.get_text(" ", strip=True)) or ""
    return out


def body_text(body, h1):
    """the award's own words: from the title's facts to the list of related awards."""
    lines = [clean(x) for x in body.get_text("\n", strip=True).split("\n")]
    lines = [x for x in lines if x]
    start = next((i + 2 for i, x in enumerate(lines) if x.startswith("Student Location")), 0)  # past the facts
    while start < len(lines) and (re.match(r"^(Deadline:?|No deadline|Applications (closed|open)|Currently open|Keep in touch)", lines[start])
                                  or (start and lines[start - 1].startswith("Deadline"))):
        start += 1
    end = next((i for i, x in enumerate(lines) if x.startswith(("Related scholarships", "Explore all our scholarships"))), len(lines))
    return lines[start:end]


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(body)
    if not name or not f.get("funding type"):
        return None, page_text
    lines = body_text(body, h1)
    text = clean(" ".join(lines)) or ""
    sentences = [x for x in re.split(r"(?<=[.!?])\s+", text) if x]
    # a sentence giving the fee a student pays ("reduces your tuition fees to £10,500") is not the value of the award
    value_line = next((x for x in sentences if re.search(r"£\s?\d", without_thresholds(x))
                       and not re.search(r"\bfees?\b[^.]{0,40}\b(to|of|above|below)\s+£|standard home fee", x, re.I)), "")
    line, lo, hi, cur = money_line(without_thresholds(value_line), "GBP") if value_line else (None, None, None, None)
    raw_deadline = f.get("deadline") or ""
    closes = parse_date(raw_deadline)
    loc = f.get("student location") or ""
    intl = bool(re.search(r"international|\beu\b|overseas", loc, re.I))
    uk = bool(re.search(r"\buk\b|\broi\b|channel islands", loc, re.I))
    if loc:  # home students named alone: domestic; international or EU named: open to them (with or without home students)
        dom, intl = (True, False) if (uk and not intl) else (False, True) if intl else (None, None)
    else:
        dom, intl = audience(text, "GB")
    levels = sorted({v for k, v in LEVEL.items() if k in (f.get("study level") or "").lower()}) or sorted(set(levels_in(name)) - {"language", "vocational"})
    automatic = bool(re.search(r"no (separate )?application( process| is required)?|automatically (be )?(considered|assessed|awarded|applied)|"
                               r"there'?s no separate application", text, re.I))
    category = category_of(name, default="") or category_of(f"{name} {value_line}") or "scholarship"
    if f.get("funding type", "").lower() == "bursary":
        category = "bursary"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    eligible = next((" ".join(lines[i + 1:i + 6]) for i, x in enumerate(lines) if re.match(r"^(who is eligible|eligibility)", x, re.I)), None)
    restricted = group_limit(name, "") or group_limit(name, "", NAME_GROUPS)
    evidence = {k: v for k, v in {"name": name, "amount": value_line if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(name))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {eligible or ''}", "GB"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(value_line) if (lo or hi) else None,
        amount_note=(clean(value_line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(text), description=text[:700] or None,
        eligibility=eligible, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f, "restricted_to": restricted}.items() if v},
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
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no funding type)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

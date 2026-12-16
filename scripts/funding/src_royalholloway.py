"""Royal Holloway, University of London's scholarships and research funding pages
(www.royalholloway.ac.uk/studying-here/fees-and-funding/scholarships/<award>/ and .../research-degrees/sources-of-funding/<fund>/):
every page in the site's sitemap. The sitemap lists each address without its trailing slash, which redirects to the same
address with one; that one hop within the site is followed. A page is read from its summary (degree type, award type,
fee status), its lead line (what it's worth) and its "Am I eligible?" and "How do I apply?" sections. robots.txt has no
rule for these pages and sets no crawl-delay.
Usage: python3 -I src_royalholloway.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "royalholloway"
BASE = "https://www.royalholloway.ac.uk"
INSTITUTION = "Royal Holloway, University of London"
META = {"name": "Royal Holloway's scholarships and research funding", "url": f"{BASE}/studying-here/fees-and-funding/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every scholarship and source-of-funding page in the sitemap"}
PAGE = re.compile(r"^https://www\.royalholloway\.ac\.uk/studying-here/fees-and-funding/(scholarships|research-degrees/sources-of-funding)/[^?#]+$")
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "postgraduate taught": "master", "postgraduate research": "phd",
         "research": "phd", "phd": "phd"}
DEADLINE = re.compile(r"\b(?:deadline|closing date|close[sd]?|apply by|submitted by|no later than)\b[^.;]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December),?\s+20\d\d)", re.I)


def summary(body):
    out = {}
    for b in body.select("div.summaryList span.bold"):
        nxt = b.find_next_sibling("span")
        k = (clean(b.get_text(" ", strip=True)) or "").lower()
        if k and nxt is not None:
            out[k] = clean(nxt.get_text(" ", strip=True)) or ""
    return out


def sections(article):
    out = {}
    for h in article.find_all(["h2", "h3", "h4"]):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3", "h4"):
                break
            items = sib.find_all("li")
            parts.append(" ".join(x.get_text(" ", strip=True) + ";" for x in items) if items else sib.get_text(" ", strip=True))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = summary(body)
    article = body.select_one("article.mainCol") or body
    if not name or not f:
        return None, page_text
    lead = article.find("h6")
    lead = clean(lead.get_text(" ", strip=True)) if lead else None
    first_p = article.find("p")
    intro = clean(first_p.get_text(" ", strip=True)) if first_p else None
    sec = sections(article)
    elig = next((v for k, v in sec.items() if "eligib" in k), None)
    how = next((v for k, v in sec.items() if "apply" in k), None)
    value_line = next((x for x in [lead, intro] if x and re.search(r"[£$€]\s?\d", x)), "") or ""
    money = without_thresholds(value_line)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if money.strip() else (None, None, None, None)
    words = " ".join(x for x in [lead, intro, elig, how] if x)
    m = DEADLINE.search(words)
    closes = parse_date(m.group(1)) if m else None
    fee = f.get("fee status type") or ""
    if fee:
        intl = bool(re.search(r"international|overseas|\beu\b", fee, re.I))
        dom = bool(re.search(r"\b(uk|home)\b", fee, re.I)) and not intl
    else:
        dom, intl = audience(words, "GB")
    degree = (f.get("degree type") or "").lower()
    levels = sorted({v for k, v in LEVEL.items() if re.search(rf"\b{k}\b", degree)}) or sorted(set(levels_in(name)) - {"language", "vocational"})
    if "sources-of-funding" in url and not levels:
        levels = ["phd"]
    if "master" in levels and "phd" in levels and "research" not in degree and "phd" not in degree:
        levels.remove("phd")
    award_type = f.get("award type") or ""
    category = category_of(f"{award_type} {name}", default="") or category_of(f"{name} {value_line}")
    if re.search(r"\b(fee )?(reduction|discount)\b", value_line, re.I) and not re.search(r"bursary|grant", award_type, re.I):
        category = "tuition_discount"
    automatic = bool(re.search(r"automatically (be )?(considered|assessed|awarded)|no (separate )?application (is )?(required|needed)|"
                               r"you (don't|do not) need to apply|no need to apply", words, re.I))
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": value_line if (lo or hi) else None, "deadline": m.group(1) if closes else None}.items() if v}
    ref = url.split("/fees-and-funding/", 1)[1].rstrip("/")
    return record(
        SOURCE, ref, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {elig or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig or ''}", "GB"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(value_line) if (lo or hi) else None,
        amount_note=(clean(value_line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=" ".join(x for x in [lead, intro] if x)[:700] or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"summary": f, "how_to_apply": (how or "")[:1500] or None,
                                   "restricted_to": group_limit(name, f"{intro or ''} {elig or ''}")}.items() if v},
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
        ref = url.split("/fees-and-funding/", 1)[1].rstrip("/")
        try:
            try:
                html = f.get(url, redirects=False)
            except HTTPError as e:  # the sitemap's address without a trailing slash: one hop within the site, never to another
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no summary; an index or guide)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

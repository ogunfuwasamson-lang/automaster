"""Torrens University Australia's scholarships (www.torrens.edu.au/how-to-apply/fees-scholarships/scholarships/...): every
scholarship page in the site's sitemap, read from its fact cards (value, study level, faculty, enrolment status,
applications close, duration) and its eligibility text. List pages (domestic, international, industry) are left out.
robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_torrens.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "torrens"
BASE = "https://www.torrens.edu.au"
INSTITUTION = "Torrens University Australia"
META = {"name": "Torrens University Australia's scholarships", "url": f"{BASE}/how-to-apply/fees-scholarships/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.torrens\.edu\.au/how-to-apply/fees-scholarships/scholarships/[^?#]+$")
GROUP_AU = re.compile(r"\b(aboriginal|torres strait islander|indigenous|first nations|refugees?|asylum seekers?|women(?!['’]s)|female|"
                      r"disabilit\w*|disabled)\b", re.I)


def cards(body):
    out = {}
    for h in body.select("h3.promotion-icon-titleontop-card__title"):
        d = h.find_next_sibling("div")
        k = (clean(h.get_text(" ", strip=True)) or "").lower()
        if k and d is not None and k not in out:
            out[k] = clean(d.get_text(" ", strip=True)) or ""
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = cards(body)
    if not name or not f.get("value"):
        return None, page_text
    elig_h = next((h for h in body.find_all(["h2", "h3"]) if (clean(h.get_text(" ", strip=True)) or "").lower() == "eligibility"
                   and "promotion" not in " ".join(h.get("class") or [])), None)
    parts = []
    for el in elig_h.find_all_next() if elig_h else []:
        if el.name in ("h2",):
            break
        if el.name in ("p", "li") and not el.find(["p", "li"]):
            parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
    elig = clean(" ".join(parts)) or None
    lead = next((clean(p.get_text(" ", strip=True)) for p in body.find_all("p") if len(p.get_text(strip=True)) > 60), None)
    value = f.get("value") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "AUD", dollar="AUD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    close_text = f.get("applications close") or ""
    closes = parse_date(close_text)
    rolling = bool(re.search(r"ongoing|open all year", close_text, re.I))
    path = url.split("/scholarships/", 1)[1]
    words = " ".join(x for x in [lead, elig] if x)
    if path.startswith("domestic/"):
        dom, intl = True, False
    elif path.startswith("international") or re.search(r"\binternational\b", name, re.I):
        dom, intl = False, True
    else:
        dom, intl = audience(words, "AU")
    limit = group_limit(name, elig or "", words=GROUP_AU)
    if limit and re.search(r"aboriginal|torres strait|first nations|indigenous", limit, re.I):
        dom, intl = True, False
    levels = sorted(set(levels_in(f"{f.get('study level') or ''} {name}")) - {"language"}) or ["bachelor"]
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": close_text if closes else None}.items() if v}
    return record(
        SOURCE, path, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {f.get('faculty') or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig or ''}", "AU"), category=category_of(name, default="") or "scholarship",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, deadlines=[{"date": closes, "label": "Applications close"}] if closes else [],
        rolling=rolling, application_mode="direct", requirements=requirements_in(words), description=lead, eligibility=elig,
        language="en", details={k: v for k, v in {"facts": f, "restricted_to": limit}.items() if v},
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
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.split("/scholarships/", 1)[1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a scholarship page (a list or guide, no value card)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

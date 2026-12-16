"""RMIT University's scholarships (www.rmit.edu.au/scholarships/coursework/<award>, /research/<award> and
/international-scholarships/<award>): every award page in the site's sitemap, read from its one-line summary (who it's for
and what it's worth), its status line ("Applications now closed"), and its sections: value and duration, number,
eligibility, how to apply, open date and close date. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_rmit.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, own_text, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "rmit"
BASE = "https://www.rmit.edu.au"
INSTITUTION = "RMIT University"
META = {"name": "RMIT University's scholarships", "url": f"{BASE}/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.rmit\.edu\.au/scholarships/(coursework|research|international-scholarships)/[^/?#]+$")
GROUP_AU = re.compile(r"\b(aboriginal|torres strait islander|indigenous|first nations|refugees?|asylum seekers?|women(?!['’]s)|female|"
                      r"disabilit\w*|disabled|neurodiverse|care leavers?|(?:son|daughter|child|children)s? of)\b", re.I)
INDIGENOUS = re.compile(r"\b(aboriginal|torres strait islander|indigenous australians?|first nations)\b", re.I)
SECTIONS = ("value and duration", "value", "number", "eligibility", "how to apply", "open date", "close date", "further information", "contact")


def sections(main):
    out = {}
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        if title not in SECTIONS:
            continue
        parts = []
        for el in h.find_all_next():
            if el.name == "h2":
                break
            if el.name in ("p", "li") and not el.find(["p", "li"]):
                parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
            elif el.name == "li" and own_text(el):  # a list item introducing a sub-list ("one or more of the following:")
                parts.append(own_text(el))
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
    sec = sections(body)
    if not name or not sec:
        return None, page_text
    lines = [clean(h.get_text(" ", strip=True)) or "" for h in body.find_all("h3")[:3]]
    summary = next((x for x in lines if len(x) > 25 and not re.search(r"^applications?\b", x, re.I)), None)
    status_line = next((x for x in lines if re.search(r"^applications?\b", x, re.I)), "")
    value = sec.get("value and duration") or sec.get("value") or ""
    worth = re.search(r"worth (?:up to )?\$\s?\d[\d,]*(?:\.\d+)?[^;.]*", summary or "")
    money_text = worth.group(0) if worth else next((x for x in re.split(r"(?<=[.;])\s+", value) if re.search(r"\$\s?\d", x)), "")
    line, lo, hi, cur = money_line(without_thresholds(money_text), "AUD", dollar="AUD") if money_text else (None, None, None, None)
    elig = sec.get("eligibility")
    close_text, open_text = sec.get("close date") or "", sec.get("open date") or ""
    closes, opens = parse_date(close_text), parse_date(open_text)
    shut = bool(re.search(r"closed", status_line, re.I))
    kind = url.split("/scholarships/", 1)[1].split("/", 1)[0]
    who = f"{summary or ''} {elig or ''}"
    if kind == "international-scholarships" or re.search(r"\binternational students?\b", summary or "", re.I):
        dom, intl = False, True
    else:
        dom, intl = audience(who, "AU")
    limit = group_limit(name, f"{summary or ''}. {elig or ''}", words=GROUP_AU)
    if limit and INDIGENOUS.search(limit) and not intl:
        dom = True
    levels = sorted(set(levels_in(f"{name} {summary or ''}")) - {"language"})
    if kind == "research" and not levels:
        levels = ["phd"]
    words = " ".join(x for x in [summary, value, elig, sec.get("how to apply")] if x)
    automatic = bool(re.search(r"automatically (be )?(considered|assessed|awarded)|no (separate )?application (is )?(required|needed)|"
                               r"you don't need to apply|you do not need to apply|no need to apply", words, re.I))
    category = category_of(name, default="") or category_of(f"{name} {money_text}")
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(f"{sec.get('contact') or ''} {sec.get('how to apply') or ''}") if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": money_text if (lo or hi) else None, "deadline": close_text if closes else None}.items() if v}
    return record(
        SOURCE, url.split("/scholarships/", 1)[1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {summary or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig or ''}", "AU"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(money_text) if (lo or hi) else None,
        amount_note=(clean(value) or "")[:400] or None, deadline=closes, opens_on=opens,
        deadlines=[{"date": closes, "label": "Close date"}] if closes else [], status="closed" if shut else None,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=summary,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"list": kind, "status_line": status_line or None, "number": sec.get("number"),
                                   "how_to_apply": (sec.get("how to apply") or "")[:1500] or None, "restricted_to": limit}.items() if v},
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no award sections)"]})
            continue
        bad = check(r, page_text)
        key = norm_for_match(r["name"])
        if not bad and key in names:  # an award listed under coursework and international is kept once
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(key)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} listed twice, folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

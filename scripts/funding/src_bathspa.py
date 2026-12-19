"""Bath Spa University's scholarships and bursaries (www.bathspa.ac.uk/students/student-finance/scholarships-and-bursaries/
<award>/): every award page in the site's sitemap, read from its title, its one-line summary and its text (who can apply,
the amount, how to apply). The "additional funding sources" pages (US federal and private loans, Canadian loans,
veterans' benefits) describe other organisations' funding and are left out. robots.txt asks for 0.5 s between requests
and has no rule for these pages.
Usage: python3 -I src_bathspa.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "bathspa"
BASE = "https://www.bathspa.ac.uk"
INSTITUTION = "Bath Spa University"
META = {"name": "Bath Spa University's scholarships and bursaries", "url": f"{BASE}/students/student-finance/scholarships-and-bursaries/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt asks for 0.5 s between requests and has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.bathspa\.ac\.uk/students/student-finance/scholarships-and-bursaries/(?!additional-funding-sources)[^?#]+/$")
DEADLINE = re.compile(r"\b(?:deadline|closing date|close[sd]?|apply by|submitted by|no later than)\b[^.;]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December),?\s+20\d\d)", re.I)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "header"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    paras = [clean(x.get_text(" ", strip=True)) for x in main.find_all(["p", "li"]) if not x.find(["p", "li"])]
    body = " ".join(p + (";" if p and not p.endswith((".", ":", ";")) else "") for p in paras if p)
    if not name or len(body) < 150 or re.search(r"^scholarships and bursaries$|\bapplication$", name, re.I):
        return None, page_text
    sentences = re.split(r"(?<=[.;])\s+", body)
    money_text = next((x for x in sentences if re.search(r"[£$€]\s?\d", x) and not re.search(r"household income|income (of|below|under)", x, re.I)), "")
    line, lo, hi, cur = money_line(without_thresholds(money_text), "GBP", dollar="USD") if money_text else (None, None, None, None)
    m = DEADLINE.search(body)
    closes = parse_date(m.group(1)) if m else None
    dom, intl = audience(body, "GB")
    if re.search(r"\bhome (uk )?(undergraduate |postgraduate )?students?\b|home fee status", body[:600], re.I):
        dom, intl = True, False  # the opening says who it's for: home students
    if re.search(r"\binternational\b", name, re.I):
        dom, intl = False, True
    levels = sorted(set(levels_in(f"{name} {body[:500]}")) - {"language", "vocational"}) or ["bachelor"]
    automatic = bool(re.search(r"automatically (be )?(considered|assessed|awarded)|no (separate )?application (is )?(required|needed)|"
                               r"you (don't|do not) need to apply", body, re.I))
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(body) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": money_text if (lo or hi) else None, "deadline": m.group(1) if closes else None}.items() if v}
    return record(
        SOURCE, url.split("/scholarships-and-bursaries/", 1)[1].rstrip("/"), name=name, url=url, apply_url=url, source_url=url,
        sponsor=INSTITUTION, provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"],
        levels=levels, fields=sorted(set(fields_in(name))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {body[:1500]}", "GB"), category=category_of(name, default="") or "bursary",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money_text) if (lo or hi) else None,
        amount_note=(clean(money_text) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(body), description=body[:800],
        eligibility=body[:1500], contact_emails=emails, language="en",
        details={k: v for k, v in {"restricted_to": group_limit(name, body[:2000])}.items() if v},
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
        ref = url.split("/scholarships-and-bursaries/", 1)[1].rstrip("/")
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (the index or too little text)"]})
            continue
        if re.search(r"\bpandemic\b", r["name"], re.I):  # the 2020-21 emergency funds, closed
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": ["an old fund (the pandemic emergency funds)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

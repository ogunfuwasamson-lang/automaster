"""Commonwealth Scholarships and Fellowships (the Commonwealth Scholarship Commission in the UK, cscuk.fcdo.gov.uk):
each scheme for candidates (Master's, PhD for least developed countries and vulnerable states, Shared, Fellowships,
Startup), from the site's own scholarship sitemap. Each page's text gives the eligible countries (matched to country
codes), the stipend, the dates and the documents, each quoted from the page. robots.txt disallows nothing.
Usage: python3 -I src_csc.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COUNTRIES, EMAIL, TODAY, Fetcher, check, clean, money_line, norm_for_match, parse_date, period_in, record, sections, write)

SOURCE = "csc"
BASE = "https://cscuk.fcdo.gov.uk"
META = {"name": "Commonwealth Scholarships and Fellowships (CSC UK)", "url": f"{BASE}/scholarships/", "publisher": "Commonwealth Scholarship Commission in the UK (FCDO)",
        "source_type": "database", "country": "GB", "terms": "robots.txt: Disallow (nothing); the Commission's own scheme pages"}
LEVEL = {"startup": [], "master": ["master"], "phd": ["phd"], "shared": ["master"], "fellowship": ["postdoc"]}  # startup before fellowship
DATE = r"\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d{2}"


def countries_named(text):
    """the countries a page names (official names and common variants), as codes."""
    t = " " + norm_for_match(text) + " "
    out = set()
    for code, c in COUNTRIES.items():
        for n in c["names"]:
            k = norm_for_match(n)
            if len(k) > 3 and f" {k} " in t:
                out.add(code)
                break
    return sorted(out - {"GB"})


def main():
    f = Fetcher(delay=1.5)
    urls = [u for u in re.findall(r"<loc>([^<]+)</loc>", f.get(f"{BASE}/cscukscholarship-sitemap.xml")) if "candidates" in u or "masters" in u or "phd" in u or "shared" in u]
    records, rejected = [], []
    for url in urls:
        s = BeautifulSoup(f.get(url), "lxml")
        main_el = s.select_one("main") or s
        for t in main_el(["script", "style", "noscript"]):
            t.decompose()
        text = clean(main_el.get_text(" ", strip=True)) or ""
        h1 = main_el.select_one("h1")
        name = clean(h1.get_text(" ", strip=True)) if h1 else None
        if not name:
            continue
        secs = sections(s, within=main_el)
        body = "\n".join(t for _, t in secs if t)
        kind = next((k for k in LEVEL if k in url), "master")
        # the stipend line, and only amounts written with £ (a sample reference "01234-SSP-UK-15" isn't money)
        stipend = "\n".join(x for x in body.split("\n") if re.search(r"stipend|living allowance|per month|grants? for", x, re.I))
        line, lo, hi, cur = money_line(stipend or body, None, dollar=None)
        dates = []
        for m in re.finditer(DATE, body):
            around = body[max(0, m.start() - 120): m.end() + 20]
            if re.search(r"deadline|close|submit|apply|by", around, re.I):
                d = parse_date(m.group(0))
                if d:
                    dates.append({"date": d, "label": clean(around)[:180]})
        upcoming = sorted(x["date"] for x in dates if x["date"] >= TODAY.isoformat())
        elig = next((t for h, t in secs if h and re.search(r"eligib|who can apply", h, re.I) and t), None)
        nats = countries_named(elig or body)
        r = record(
            SOURCE, url.rstrip("/").rsplit("/", 1)[-1],
            name=name.replace(" – information for candidates", "").replace(" - information for candidates", ""),
            url=url,
            source_url=url,
            sponsor="Commonwealth Scholarship Commission in the UK (funded by the FCDO)",
            provider_type="government",
            provider_country="GB",
            host_countries=["GB"],
            regions=["commonwealth"],
            levels=LEVEL[kind],
            fields=["any"],
            nationalities=nats,
            domestic_only=False,
            intl_eligible=True,
            category="fellowship" if "fellowship" in url else "scholarship",
            full_funding=True if kind in ("master", "phd", "shared") and re.search(r"tuition|airfare|stipend", body, re.I) else None,
            amount_min=lo, amount_max=hi, currency=cur, amount_period=period_in(line) if line else None, amount_note=line,
            deadline=upcoming[0] if upcoming else None,
            deadlines=dates[:10],
            application_mode="nomination" if re.search(r"nominat", body, re.I) else "direct",
            description=next((t for h, t in secs if t and len(t) > 120), None),
            eligibility=elig,
            contact_emails=sorted(set(EMAIL.findall(text)))[:3],
            language="en",
            details={"scheme": kind, "eligible_countries_named": len(nats)},
            evidence={k: v for k, v in {"name": name, "amount": line, "deadline": dates[0]["label"] if dates else None,
                                        "eligibility": (elig or "")[:300] or None}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, f"{text}\n{body}")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

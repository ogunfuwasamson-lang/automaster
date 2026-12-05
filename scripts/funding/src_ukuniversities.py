"""UK universities' own scholarship lists (one parser per university; add more as they're checked): each award's name,
value, who can apply by fee status (UK, international) and status, from the university's own search pages. The search
service's redirect links are never followed: each award's own address is taken from them.
Usage: python3 -I src_ukuniversities.py
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, category_of, check, clean, money_line, record, write

SOURCE = "ukuniversities"
META = {"name": "UK universities' own scholarship lists", "url": "https://www.leeds.ac.uk/scholarships", "publisher": "each university",
        "source_type": "university", "country": "GB", "terms": "each university's robots.txt obeyed; their own scholarship search pages"}


def leeds(f):
    base = "https://www.leeds.ac.uk/scholarships"
    first = f.get(base)
    pages = max([int(x) for x in re.findall(r"page=(\d+)", first)] or [1])
    out = []
    for n in range(1, pages + 1):
        url = base if n == 1 else f"{base}?query=&page={n}"
        html = first if n == 1 else f.get(url)
        s = BeautifulSoup(html, "lxml")
        text = clean(s.get_text(" ", strip=True)) or ""
        for card in (s.select_one("main") or s).select("article"):
            a = card.select_one("a[href]")
            if not a:
                continue
            q = urllib.parse.parse_qs(urllib.parse.urlsplit(a["href"]).query)
            link = (q.get("url") or [a["href"]])[0]
            parts = [clean(x) for x in card.get_text("|", strip=True).split("|") if clean(x)]
            facts = {parts[i].lower(): parts[i + 1] for i in range(1, len(parts) - 1) if parts[i].lower() in ("award value", "fee status", "status")}
            out.append(("The University of Leeds", parts[0], link, facts, text, url))
    return out


UNIVERSITIES = [leeds]


def main():
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    for collect in UNIVERSITIES:
        try:
            items = collect(f)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": collect.__name__, "name": None, "problems": [str(e)]})
            continue
        for uni, name, link, facts, text, page_url in items:
            value = facts.get("award value")
            fee = (facts.get("fee status") or "").lower()
            line, lo, hi, cur = money_line(value or "", "GBP", dollar=None)
            intl = "international" in fee
            pct = re.search(r"(\d{1,3})\s?%", value or "")
            r = record(
                SOURCE, f"{collect.__name__}/{link.rstrip('/').rsplit('/', 2)[-2] if '/scholarship/' in link else name}",
                name=name, url=link, source_url=page_url, sponsor=uni, provider_type="university", institution=uni,
                provider_country="GB", host_countries=["GB"], levels=[], fields=[],
                domestic_only=not intl and bool(fee), intl_eligible=intl if fee else None,
                category=category_of(f"{name} {value or ''}"),
                amount_min=lo, amount_max=hi, currency=cur, amount_note=value,
                status="open" if (facts.get("status") or "").lower() == "open" else ("closed" if (facts.get("status") or "").lower() == "closed" else None),
                application_mode="direct", description=f"{name}: {value}." if value else None, language="en",
                details={"fee_status": facts.get("fee status"), "listed_status": facts.get("status"), **({"percent_off": int(pct.group(1))} if pct else {})},
                evidence={k: v for k, v in {"name": name, "amount": value, "eligibility": facts.get("fee status")}.items() if v},
                review_state="auto_verified",
            )
            bad = check(r, text)
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

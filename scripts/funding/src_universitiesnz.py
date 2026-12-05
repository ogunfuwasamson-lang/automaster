"""Universities New Zealand's national scholarships (universitiesnz.ac.nz): every undergraduate and postgraduate
scholarship it administers for trusts, donors and industry, from its own lists and each scholarship's page. Most are
for New Zealand citizens and residents and are labelled so. robots.txt asks for 10 seconds between requests, which is
kept. Also a way in to New Zealand's awards where a university's own site refuses automated requests (Otago).
Usage: python3 -I src_universitiesnz.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, parse_date,
                    period_in, record, sections, write)

SOURCE = "universitiesnz"
BASE = "https://www.universitiesnz.ac.nz"
LISTS = {"postgraduate": f"{BASE}/scholarships/postgraduate-scholarships", "undergraduate": f"{BASE}/scholarships/undergraduate-scholarships"}
META = {"name": "Universities New Zealand scholarships", "url": f"{BASE}/scholarships-and-awards", "publisher": "Universities New Zealand – Te Pōkai Tara",
        "source_type": "database", "country": "NZ", "terms": "robots.txt: Crawl-delay 10 (kept); scholarship pages allowed"}
DATE = r"\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d{2}"


def links(f, url):
    s = BeautifulSoup(f.get(url), "lxml")
    main = s.select_one("main") or s
    out = []
    for a in main.select("a[href]"):
        href = a["href"]
        href = BASE + href if href.startswith("/") else href
        if href.startswith(f"{BASE}/scholarships/") and not href.rstrip("/").endswith(("postgraduate-scholarships", "undergraduate-scholarships")) and ".pdf" not in href:
            out.append(href.split("#")[0])
    return list(dict.fromkeys(out))


def main():
    f = Fetcher(delay=10)
    records, rejected = [], []
    for level, url in LISTS.items():
        try:
            pages = links(f, url)
        except (HTTPError, Blocked) as e:
            print(level, "list failed:", e)
            continue
        for u in pages:
            try:
                html = f.get(u)
            except (HTTPError, Blocked) as e:
                rejected.append({"source_ref": u, "name": None, "problems": [str(e)]})
                continue
            s = BeautifulSoup(html, "lxml")
            main_el = s.select_one("main") or s
            for t in main_el(["script", "style", "noscript", "nav"]):
                t.decompose()
            text = clean(main_el.get_text(" ", strip=True)) or ""
            h1 = main_el.select_one("h1") or s.select_one("h1")
            name = clean(h1.get_text(" ", strip=True)) if h1 else None
            if not name:
                continue
            secs = sections(s, within=main_el)
            body = "\n".join(t for _, t in secs if t)
            value = next((t for h, t in secs if h and re.search(r"value|amount|tenure|emolument", h, re.I) and t), None)
            line, lo, hi, cur = money_line(value or body, "NZD", dollar="NZD")
            closes = []
            for m in re.finditer(DATE, body):
                around = body[max(0, m.start() - 100): m.end() + 10]
                if re.search(r"clos|deadline|due|applications? (must|should)", around, re.I):
                    d = parse_date(m.group(0))
                    if d:
                        closes.append((d, clean(around)))
            upcoming = sorted(c for c in closes if c[0] >= TODAY.isoformat())
            dl = upcoming[0] if upcoming else (max(closes) if closes else None)
            elig = next((t for h, t in secs if h and re.search(r"eligib|who can apply|criteria", h, re.I) and t), None)
            dom, intl = audience(f"{elig or ''} {body}", "NZ")
            r = record(
                SOURCE, u.rstrip("/").rsplit("/", 1)[-1],
                name=name, url=u, source_url=u,
                sponsor="Universities New Zealand – Te Pōkai Tara (administering for the scholarship's trust or donor)",
                provider_type="other", provider_country="NZ",
                host_countries=[] if re.search(r"overseas|abroad|to oxford|to cambridge|united kingdom|harvard", f"{name} {body}", re.I) else ["NZ"],
                levels=["bachelor"] if level == "undergraduate" else (sorted(set(levels_in(f"{name} {body}")) & {"master", "phd", "postdoc"}) or ["master", "phd"]),
                fields=fields_in(name), domestic_only=dom if dom is not None else True, intl_eligible=intl if intl is not None else False,
                category=category_of(name), amount_min=lo, amount_max=hi, currency=cur, amount_period=period_in(line) if line else None, amount_note=line,
                deadline=dl[0] if dl else None, deadlines=[{"date": d, "label": lab[:160]} for d, lab in sorted(set(closes))][:6],
                application_mode="direct", description=next((t for _, t in secs if t and len(t) > 100), None), eligibility=elig,
                contact_emails=sorted(set(EMAIL.findall(text)))[:3], language="en",
                details={"list": level, "audience_note": None if dom is not None else "New Zealand's national scholarships: most are for its citizens and residents"},
                evidence={k: v for k, v in {"name": name, "amount": line, "deadline": dl[1] if dl else None, "eligibility": (elig or "")[:300] or None}.items() if v},
                review_state="auto_verified",
            )
            bad = check(r, f"{text}\n{body}")
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"fetched {f.fetched}")


if __name__ == "__main__":
    main()

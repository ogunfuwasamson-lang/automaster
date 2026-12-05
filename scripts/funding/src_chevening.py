"""Chevening (the UK government's scholarships, chevening.org): one record per country or territory, since each runs
its own competition through the British embassy there (its own page, its own application status), plus Chevening's
fellowships and its partners' co-funded awards. Pages come from the site's own sitemaps; robots.txt disallows only
/wp-admin/. The shared terms (one-year master's in the UK; the round's opening, closing and offer dates) are quoted from
Chevening's scholarships and timeline pages; each country page's own words give its status.
Usage: python3 -I src_chevening.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, check, clean, html_text, iso, parse_date, record, sections, write)

SOURCE = "chevening"
BASE = "https://www.chevening.org"
META = {"name": "Chevening Scholarships, fellowships and partner awards", "url": f"{BASE}/scholarships/", "publisher": "UK Foreign, Commonwealth and Development Office (FCDO)",
        "source_type": "database", "country": "GB", "terms": "robots.txt disallows /wp-admin/ only; pages listed in the site's own sitemaps"}
FUNDER = "UK Foreign, Commonwealth and Development Office (FCDO)"
REGION_PAGES = {"south caucasus": ["AM", "AZ", "GE"]}  # a page for several countries


def urls(f, kind):
    return re.findall(r"<loc>([^<]+)</loc>", f.get(f"{BASE}/wp-sitemap-posts-{kind}-1.xml"))


def shared(f):
    """the words every country's record shares: what Chevening is and the round's dates."""
    main = html_text(f.get(f"{BASE}/scholarships/")) or ""
    timeline = html_text(f.get(f"{BASE}/scholarships/application-timeline/")) or ""
    what = re.search(r"Chevening Scholarships enable outstanding emerging leaders from all over the world to pursue one-year master.s degrees in the UK", main)
    opens = re.search(r"([A-Z][a-z]+ 20\d{2}) Applications open", timeline)
    closes = re.search(r"([A-Z][a-z]+ 20\d{2}) Applications close", timeline)
    offer = re.search(r"(\d{1,2} [A-Z][a-z]+ 20\d{2}) Offer deadline", timeline)
    return {"what": what.group(0) if what else None, "opens": opens.group(0) if opens else None, "closes": closes.group(0) if closes else None,
            "offer": offer.group(0) if offer else None, "offer_date": parse_date(offer.group(1)) if offer else None, "text": f"{main}\n{timeline}"}


def page(f, url):
    s = BeautifulSoup(f.get(url), "lxml")
    main = s.select_one("main") or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    h1 = main.select_one("h1")
    return {"h1": clean(h1.get_text(" ", strip=True)) if h1 else None, "text": clean(main.get_text(" ", strip=True)) or "",
            "sections": sections(s, within=main)}


def status_of(text):
    if re.search(r"closed for applications|applications? (for [^.]{0,40})?(are|is) (now )?closed", text, re.I):
        return "closed"
    if re.search(r"applications? (for [^.]{0,40})?(are|is) (now )?open|open for applications|apply now", text, re.I):
        return "open"
    return None


def country_record(url, p, sh):
    m = re.match(r"^Chevening in (.+)$", p["h1"] or "")
    country = clean(m.group(1)) if m else None
    code = iso(country) if country else None
    codes = [code] if code else REGION_PAGES.get((country or "").lower(), [])
    st = status_of(p["text"])
    st_quote = re.search(r"[^.]{0,80}(closed for applications|are now closed|are now open|open for applications)[^.]{0,40}", p["text"], re.I)
    dl = None
    for d in re.finditer(r"\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d{2}", p["text"]):
        around = p["text"][max(0, d.start() - 120): d.end() + 20]
        if re.search(r"close|deadline", around, re.I) and (parse_date(d.group(0)) or "") >= TODAY.isoformat():
            dl = (parse_date(d.group(0)), clean(around))
            break
    funded = re.search(r"Funded by the Foreign, Commonwealth and Development Office", p["text"])
    evidence = {k: v for k, v in {"name": p["h1"], "status": clean(st_quote.group(0)) if st_quote else None, "deadline": dl[1] if dl else None,
                                  "funder": funded.group(0) if funded else None, "programme": sh["what"]}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1],
        name=f"Chevening Scholarships: {country or p['h1']}",
        url=url,
        apply_url=url,
        source_url=url,
        sponsor=FUNDER,
        provider_type="government",
        provider_country="GB",
        host_countries=["GB"],
        levels=["master"],
        fields=["any"],
        nationalities=codes,
        domestic_only=False,
        intl_eligible=True,
        category="scholarship",
        duration_months=12,
        deadline=dl[0] if dl else None,
        deadlines=[{"date": dl[0], "label": dl[1]}] if dl else [],
        status=st if not dl else None,
        application_mode="direct",
        description=sh["what"],
        eligibility=f"Citizens of {country} (Chevening's country page for {country}); see Chevening's eligibility page for the work experience and other requirements."
        if country else None,
        language="en",
        details={"country": country, "round": {"opens": sh["opens"], "closes": sh["closes"], "offer_deadline": sh["offer"]},
                 "eligibility_page": f"{BASE}/scholarships/who-can-apply/", "timeline_page": f"{BASE}/scholarships/application-timeline/",
                 "partner_awards": f"{BASE}/scholarships/partner-awards/"},
        evidence=evidence,
        review_state="auto_verified" if codes else "needs_review",
    )


def other_record(url, p, kind, sh):
    secs = [(h, t) for h, t in p["sections"] if t]
    intro = next((t for h, t in secs if t and len(t) > 80), None)
    name = p["h1"]
    if kind == "partners" and name and "chevening" not in name.lower():
        name = f"Chevening partner award: {name}"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(p["text"])})[:3]
    is_uni = bool(re.search(r"universit|college|school of|institute", p["h1"] or "", re.I))
    return record(
        SOURCE, f"{kind}/{url.rstrip('/').rsplit('/', 1)[-1]}",
        name=name,
        url=url,
        source_url=url,
        sponsor=f"{FUNDER} with {p['h1']}" if kind == "partners" else FUNDER,
        provider_type="university" if kind == "partners" and is_uni else "government",
        provider_country="GB",
        host_countries=["GB"],
        levels=["master"] if kind == "partners" else [],
        category="fellowship" if kind == "fellowships" else "scholarship",
        application_mode="direct",
        description=intro,
        contact_emails=emails,
        intl_eligible=True,
        domestic_only=False,
        language="en",
        details={"kind": "Chevening fellowship" if kind == "fellowships" else "a partner's co-funded Chevening award"},
        evidence={"name": p["h1"]} if p["h1"] else {},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    sh = shared(f)
    records, rejected = [], []
    for kind in ("scholarships", "fellowships", "partners"):
        for url in urls(f, kind):
            try:
                p = page(f, url)
            except (HTTPError, Blocked) as e:
                rejected.append({"source_ref": url, "name": None, "problems": [str(e)]})
                continue
            if not p["h1"]:
                continue
            r = country_record(url, p, sh) if kind == "scholarships" else other_record(url, p, kind, sh)
            bad = check(r, f"{p['text']}\n{sh['text']}")
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        print(kind, len(records), flush=True)
    write(SOURCE, META, records, rejected)
    print(f"fetched {f.fetched}")


if __name__ == "__main__":
    main()

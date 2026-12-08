"""Scholarship America's programme pages (scholarshipamerica.org/scholarship/<slug>/): the scholarships it designs and
runs for companies, foundations, associations and community funds. Each programme has its own page with its status,
deadline, award amount, the kinds of school it pays for, the states it's open to, eligibility, awards and
requirements, and the programme's own support mailbox. Programmes for one company's employees or their families are
kept and labelled (details.restricted_to), so the matcher never offers them to other students. robots.txt allows the
pages (it disallows one plugin file); they're listed in the site's own scholarship sitemaps. The old addresses on
learnmore.scholarsapply.org now redirect here.
Usage: python3 -I src_scholarshipamerica.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, html_text, levels_in, parse_date,
                    parse_money, record, requirements_in, sections, write)

SOURCE = "scholarshipamerica"
BASE = "https://scholarshipamerica.org"
META = {"name": "Scholarship America programmes", "url": f"{BASE}/students/browse-scholarships/", "publisher": "Scholarship America (administers each sponsor's programme)",
        "source_type": "database", "country": "US", "terms": "robots.txt allows the programme pages; listed in the site's own scholarship sitemaps"}

# the kinds of school a programme pays for, as its pages name them
INSTITUTIONS = {"four-year university": "bachelor", "community or technical college": "bachelor", "graduate school": "master",
                "vocational-technical or trade school": "vocational", "trade school": "vocational"}
STATUS = {"open": "open", "closed": "closed", "coming soon": "upcoming", "opening soon": "upcoming", "upcoming": "upcoming"}
US_STATES = {"Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE",
             "District of Columbia": "DC", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA",
             "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN",
             "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ",
             "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR",
             "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT",
             "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY", "Puerto Rico": "PR",
             "Guam": "GU", "U.S. Virgin Islands": "VI", "American Samoa": "AS", "Northern Mariana Islands": "MP"}

# a programme for one company's (or union's, or credit union's) people: its eligibility names its employees, retirees,
# members or customers. A line that shuts some of them out ("... are NOT eligible") isn't one
_WHOSE = re.compile(r"\b(employees?|retirees?|associates|team members?|partners? of|members? of|union members?|credit union members?|account holders?|"
                    r"customers?|policyholders?|franchisees?|crew members?|staff members?|personnel|workers? of)\b", re.I)
_SHUT = re.compile(r"\b(not eligible|ineligible|are not|is not|excluded|may not)\b", re.I)


def restricted_to(eligibility):
    """the line of the eligibility that limits a programme to one organisation's people, or None."""
    for line in (eligibility or "").split("\n"):
        if _WHOSE.search(line) and not _SHUT.search(line):
            return clean(line)[:300]
    return None


def facts(soup):
    """the facts box: {label: value} (Award Amount, Deadline, Institutions, State/Territory)."""
    box = soup.select_one("dl.scholarship-content__information")
    if not box:
        return {}
    return {clean(dt.get_text(" ", strip=True)): clean(dd.get_text(" ", strip=True)) for dt, dd in zip(box.select("dt"), box.select("dd"))}


def parse(url, html):
    soup = BeautifulSoup(html, "lxml")
    page = html_text(html) or ""
    title = soup.select_one("h1") or soup.select_one("h2.scholarship-content__title")
    name = clean(title.get_text(" ", strip=True)) if title else None
    if not name or name.lower().startswith("404"):
        return None, page
    st = soup.select_one(".scholarship-content__status")
    status_word = clean(st.get_text(" ", strip=True)).lower() if st else None
    f = facts(soup)
    amount_text = f.get("Award Amount")
    lo, hi, cur = parse_money(amount_text or "", default_currency="USD")
    deadline_text = f.get("Deadline")
    if not deadline_text:
        d = soup.select_one(".scholarship-content__deadline")
        deadline_text = clean(re.sub(r"^\s*Deadline\s*", "", d.get_text(" ", strip=True))) if d else None
    deadline_day = re.match(r"[A-Z][a-z]+ \d{1,2}, 20\d{2}", deadline_text or "")
    deadline = parse_date(deadline_day.group(0)) if deadline_day else None
    institutions = f.get("Institutions") or ""
    states_text = f.get("State/Territory") or ""
    states = sorted({US_STATES[s.strip()] for s in states_text.split(",") if s.strip() in US_STATES})
    body = soup.select_one("main") or soup
    parts = {(clean(h) or "").lower(): t or "" for h, t in sections(body, levels=("h2", "h3"))}
    eligibility = parts.get("eligibility")
    awards = parts.get("awards")
    requirements = parts.get("requirements")
    lead = soup.select_one('meta[name="description"]') or soup.select_one('meta[property="og:description"]')
    description = clean(lead.get("content")) if lead and lead.get("content") else None
    text = "\n".join(x for x in [name, description, eligibility, awards, requirements] if x)
    levels = sorted({v for k, v in INSTITUTIONS.items() if k in institutions.lower()} | (set(levels_in(text)) & {"bachelor", "master", "phd", "vocational"}))
    domestic, intl = audience(text, "US")
    limited = restricted_to(eligibility)
    support = [a.get("href", "")[7:].split("?")[0] for a in soup.select('.scholarship-content__support a[href^="mailto:"]')]
    emails = [e for e in support if EMAIL.fullmatch(e) and e.lower().endswith("@scholarshipamerica.org")]
    tel = soup.select_one('.scholarship-content__support a[href^="tel:"]')
    phone = clean(tel.get_text(" ", strip=True)) if tel else None
    sponsor = clean(re.sub(r"\s+(Scholarships?|Scholars?)( (Program|Programs|Fund|Award|Awards))?$|\s+(Program|Fund)$", "", name)) or name
    slug = url.rstrip("/").split("/")[-1]
    r = record(
        SOURCE, slug,
        name=name, url=url, apply_url=url, source_url=url,
        sponsor=sponsor,
        provider_type="foundation" if re.search(r"\b(foundation|fund|trust|endowment)\b", name, re.I) else ("company" if limited else "other"),
        provider_country="US", host_countries=["US"],
        levels=levels, fields=fields_in(text),
        domestic_only=domestic, intl_eligible=intl,
        category=category_of(name, "scholarship"), application_mode="direct",
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period="one_off" if (lo or hi) else None, amount_note=amount_text,
        deadline=deadline, status=STATUS.get(status_word or ""),
        eligibility=eligibility, description=description,
        requirements=requirements_in(text), contact_emails=emails, contact_phone=phone, language="en",
        details={k: v for k, v in {"administrator": "Scholarship America", "institutions": institutions or None, "states": states or None, "states_text": states_text or None,
                                   "awards": awards, "requirements_text": requirements, "restricted_to": limited,
                                   "status_on_page": status_word, "deadline_text": deadline_text}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": amount_text if (lo or hi) else None, "deadline": deadline_day.group(0) if deadline_day else None,
                                    "restricted_to": limited}.items() if v},
        review_state="auto_verified",
    )
    return r, page


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    urls = []
    for sm in ("scholarship-sitemap.xml", "scholarship-sitemap2.xml"):
        urls += re.findall(r"<loc>([^<]+)</loc>", f.get(f"{BASE}/{sm}", cache=False))
    urls = sorted(set(u for u in urls if "/scholarship/" in u))
    urls = urls[:limit] if limit else urls
    records, rejected = [], []
    for i, url in enumerate(urls, 1):
        try:
            r, page = parse(url, f.get(url))
        except HTTPError as e:
            rejected.append({"source_ref": url.rstrip("/").split("/")[-1], "name": None, "problems": [str(e)]})
            continue
        except Blocked as e:
            print(f"blocked at {url}: {e}")
            break
        if not r:
            rejected.append({"source_ref": url.rstrip("/").split("/")[-1], "name": None, "problems": ["page not found"]})
            continue
        bad = check(r, page)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 100 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"programmes {len(urls)}, kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

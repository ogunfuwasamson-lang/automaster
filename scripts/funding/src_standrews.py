"""The University of St Andrews' scholarships catalogue (www.st-andrews.ac.uk/study/scholarships/scholarships-catalogue/
<category>/<award>/): every award page in the site's sitemap, read from its application dates (opens, closes,
notification, entry), its value and duration, and its application restrictions (study level, subjects or schools,
domicile for fee status, prospective or current students, geographical criteria, how applications are assessed). Awards
run by outside bodies (a society, a trust) are listed too, with that body as the sponsor. robots.txt asks for 10 seconds
between requests, which this keeps (the run takes about 40 minutes).
Usage: python3 -I src_standrews.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, iso, money_line, parse_date, period_in,
                    record, requirements_in, write)

SOURCE = "standrews"
BASE = "https://www.st-andrews.ac.uk"
INSTITUTION = "University of St Andrews"
META = {"name": "The University of St Andrews' scholarships catalogue", "url": f"{BASE}/study/scholarships/scholarships-catalogue/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt's 10-second delay kept; every award page in the sitemap"}
LEAF = re.compile(r"^https://www\.st-andrews\.ac\.uk/study/scholarships/scholarships-catalogue/[^/]+/[^/]+/?$")
LEVEL = {"undergraduate": "bachelor", "postgraduate taught": "master", "postgraduate research": "phd"}
GROUP = re.compile(r"\b(women|female|Muslims?|Black|refugees?|asylum seekers?|care[- ](?:experienced|leavers?)|estranged|disabilit\w*|"
                   r"veterans?|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
HOME = re.compile(r"^(scotland home|rest of uk|home|uk|channel islands|isle of man|republic of ireland|ireland|islands)$", re.I)


def restrictions(main):
    """the application restrictions rows: {label: value}."""
    out = {}
    h2 = main.find(id="restrictions") or next((h for h in main.find_all("h2") if "restriction" in h.get_text().lower()), None)
    box = h2.find_next_sibling("div") if h2 else None
    for row in (box.select("div.row") if box else []):
        h3 = row.find("h3")
        val = row.select_one("div.text-muted") or (row.find_all("div")[-1] if row.find_all("div") else None)
        if h3 and val:
            out[clean(h3.get_text(" ", strip=True))] = clean(val.get_text(" ", strip=True)) or ""
    return out


def facts(main):
    out, links = {}, {}
    for dl in main.select("dl"):
        for dt in dl.select("dt"):
            dd = dt.find_next_sibling("dd")
            if dd:
                label = clean(dt.get_text(" ", strip=True))
                out[label] = clean(dd.get_text(" ", strip=True)) or ""
                a = dd.find("a", href=True)
                if a:
                    links[label] = (clean(a.get_text(" ", strip=True)) or "", urllib.parse.urljoin(BASE, a["href"]))
    return out, links


def section(main, title):
    h2 = next((h for h in main.find_all("h2") if (clean(h.get_text(" ", strip=True)) or "").lower().startswith(title)), None)
    if not h2:
        return None
    bits = []
    for sib in h2.find_next_siblings():
        if sib.name == "h2":
            break
        bits.append(sib.get_text(" ", strip=True))
    return clean(" ".join(bits)) or None


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None  # on one line
    rx = restrictions(main)
    if not name or not rx:
        return None, page_text
    f, links = facts(main)
    intro = next((clean(p.get_text(" ", strip=True)) for p in h1.find_all_next("p") if len(p.get_text(strip=True)) > 60), None) if h1 else None
    value = section(main, "value of award") or ""
    duration = section(main, "duration of award")
    first_value = re.split(r"(?<=\.)\s", value, maxsplit=1)[0] if value else ""
    line, lo, hi, cur = money_line(first_value, "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", first_value) else (None, None, None, None)
    domicile = [x.strip() for x in (rx.get("Domicile for fee status") or "").split(",") if x.strip()]
    # "No restrictions" and "PGT Online" (online taught postgraduates, wherever they live) are open to everyone
    intl = any(re.search(r"overseas|international|\bEU\b|no restrictions|online", d, re.I) for d in domicile)
    dom = bool(domicile) and all(HOME.match(d) for d in domicile)
    levels = sorted({LEVEL[k] for x in (rx.get("Study level") or "").lower().split(",") for k in LEVEL if k == x.strip()})
    subjects = rx.get("Subjects") or ""
    schools = rx.get("Schools") or ""
    fields = ["any"] if re.search(r"no restrictions", subjects, re.I) or (not subjects and not schools) else sorted(set(fields_in(f"{subjects} {schools}")))
    geo = [re.sub(r"\s*\(.*?\)\s*", "", g).strip() for g in (rx.get("Geographical criteria") or "").split(",") if g.strip()]
    codes = sorted({c for c in (iso(g) for g in geo) if c})
    who = (rx.get("Available to") or "").lower()
    stage = "entrance" if "prospective" in who and "current" not in who else "in_course" if "current" in who and "prospective" not in who else None
    assess = rx.get("Application assessment") or ""
    opens, closes = parse_date(f.get("Application period opens") or ""), parse_date(f.get("Application period closes") or "")
    words = " ".join(x for x in [intro, page_text[:4000]] if x)
    automatic = bool(re.search(r"automatically considered|no (separate )?application (is )?(required|needed)|you do not need to apply|will be considered automatically",
                               words, re.I))
    contact = links.get("Contact")
    # an outside body's website as the contact means the award is theirs; an email address, or the university's own
    # helpdesk ("Ask a question"), is just a contact
    group = [x for x in re.split(r"(?<=[.;])\s+", intro or "") if GROUP.search(x) and not re.search(r"prefer|priority|encouraged", x, re.I)][:1]
    host = urllib.parse.urlsplit(contact[1]).netloc if contact else ""
    outside = bool(contact and re.match(r"^https?://", contact[1]) and not re.search(r"st-?andrews", host)
                   and not re.match(r"(?i)^(ask a question|contact( us)?|e-?mail|enquir\w+|get in touch)$", contact[0] or ""))
    # a mailto: link can end with the sentence's full stop ("mailto:pgscholarships@st-andrews.ac.uk.")
    mailto = contact[1][7:].split("?")[0].rstrip(".,;") if contact and contact[1].startswith("mailto:") else ""
    emails = sorted({e for e in set(EMAIL.findall(f.get("Contact") or "")) | {mailto} if e and EMAIL.fullmatch(e)})
    sponsor = re.sub(r"\s+(website|web ?page)$", "", contact[0], flags=re.I) if outside and contact[0] else INSTITUTION
    evidence = {k: v for k, v in {"name": name, "amount": first_value if (lo or hi) else None,
                                  "deadline": f.get("Application period closes") if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").split("/scholarships-catalogue/", 1)[-1], name=name, url=url, apply_url=contact[1] if outside else url,
        source_url=url, sponsor=sponsor, provider_type="foundation" if outside else "university", provider_country="GB", institution=INSTITUTION,
        host_countries=["GB"], levels=levels, fields=fields, domestic_only=dom, intl_eligible=intl if domicile else None, nationalities=codes,
        category=category_of(name), amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(first_value) if (lo or hi) else None, amount_note=value[:300] or None,
        opens_on=opens if opens and opens > TODAY.isoformat() else None, deadline=closes,
        deadlines=[{"date": closes, "label": "Application period closes"}] if closes else [],
        application_mode="automatic" if automatic else ("direct" if outside else "via_university"),
        requirements={**requirements_in(words), **({"need_based": True} if re.search(r"financial need|hardship|means tested", assess, re.I) else {})},
        description=intro, eligibility=clean("; ".join(f"{k}: {v}" for k, v in rx.items())) or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"restrictions": rx or None, "duration": duration, "notification": f.get("Notification date"),
                                   "entry": f.get("Entry"), "stage": stage, "assessment": assess or None,
                                   "geographical_criteria": rx.get("Geographical criteria"),
                                   # a place the country list can't name ("Fife"); not "No restrictions" or "All non-UK nations"
                                   "restricted_to": clean(group[0])[:300] if group else
                                   f"Geographical criteria: {rx['Geographical criteria']}" if rx.get("Geographical criteria") and not codes
                                   and not re.search(r"no restrictions|\ball\b|\bany\b|non-uk", rx["Geographical criteria"], re.I) else None
                                   }.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=10)
    sitemap = f.get(f"{BASE}/sitemap.xml")
    urls = sorted({u.strip() for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", sitemap) if LEAF.match(u.strip())})
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected = [], []
    for i, url in enumerate(urls[:limit] if limit else urls, 1):
        ref = url.rstrip("/").split("/scholarships-catalogue/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no application restrictions)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 25 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

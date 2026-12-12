"""The University of Sydney's scholarship pages (www.sydney.edu.au/scholarships/a/ to /e/...): every scholarship page in
the site's sitemap, domestic and international, read from each page's highlights table (value, who it's for and at
what level, open and close dates, written day first), its kind ("A coursework scholarship", "A research scholarship")
and its how to apply, benefits and who's eligible sections. robots.txt has no rule for these pages.
Usage: python3 -I src_sydney.py [max_pages]
"""
import os
import re
import sys
from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, parse_date,
                    period_in, record, requirements_in, write)

SOURCE = "sydney"
BASE = "https://www.sydney.edu.au"
INSTITUTION = "The University of Sydney"
META = {"name": "The University of Sydney's scholarships", "url": f"{BASE}/scholarships/", "publisher": INSTITUTION, "source_type": "university",
        "country": "AU", "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.sydney\.edu\.au/scholarships/[a-e]/[^/]+\.html$")
# Australia's own Indigenous students: an award only for them is domestic, whatever else the page says
ATSI_ONLY = re.compile(r"\b(be|are|you must be|must be|applicants must be|open to|available to|only for|for|identify as)\s+(an?\s+)?(australian\s+)?"
                       r"(aboriginal|torres strait island(er)?|indigenous australian)\b", re.I)
RESTRICT = re.compile(r"(?:self-identif\w+ as|\bidentify as)\s+(?:an?\s+)?(?:Aboriginal|Torres Strait|Indigenous|First Nations|wom[ae]n|female|"
                      r"LGBT\w*|gender|non-binary|trans\w*|refugee|culturally|person with (?:a )?disabilit\w*|having a disabilit\w*)[^.;]{0,100}|"
                      r"\b(?:Aboriginal|Torres Strait Islander|Indigenous|First Nations|female|women)\s+(?:and/or Torres Strait Islander\s+)?"
                      r"(?:students?|applicants?|candidates?|scholars?|researchers?|people)\b[^.;]{0,100}|"
                      r"\b(?:students?|applicants?|candidates?) (?:from|who (?:are|have been) (?:from|living in)|living in|residing in) "
                      r"(?:a |an )?(?:rural|regional|remote|low[- ]socio-?economic|refugee)[^.;]{0,100}|"
                      r"\b(?:sons?|daughters?|children|dependants?|dependents?) of (?:a |an )?(?:current |former |deceased )?"
                      r"(?:employees?|members?|staff|veterans?)[^.;]{0,100}", re.I)


def preferred(text, start):
    before = text[:start]
    one = before.rfind(". ")
    two = before.rfind(". ", 0, one) if one > 0 else -1
    return bool(re.search(r"prefer|priority|first consideration|encouraged to apply", text[two + 1 if two >= 0 else 0:start], re.I))


def highlights(main):
    """the highlights table: {column: (text, [bullets])}."""
    h2 = next((h for h in main.find_all("h2") if (clean(h.get_text(" ", strip=True)) or "").lower() == "highlights"), None)
    table = h2.find_next("table") if h2 else None
    if not table:
        return {}
    rows = table.find_all("tr")
    if len(rows) < 2:
        return {}
    heads = [(clean(th.get_text(" ", strip=True)) or "").lower() for th in rows[0].find_all(["th", "td"])]
    cells = rows[1].find_all("td")
    out = {}
    for head, td in zip(heads, cells):
        bullets = [clean(li.get_text(" ", strip=True)) for li in td.find_all("li")]
        out[head] = (clean(td.get_text(" ", strip=True)) or "", [b for b in bullets if b])
    return out


def section_text(main, title):
    h2 = next((h for h in main.find_all(["h2", "h3"]) if (clean(h.get_text(" ", strip=True)) or "").lower() == title), None)
    if not h2:
        return None, None
    bits, link = [], None
    for sib in h2.find_next_siblings():
        if sib.name in ("h2", "h3"):
            break
        bits.append(sib.get_text(" ", strip=True))
        a = sib.find("a", href=re.compile(r"^https?://")) if hasattr(sib, "find") else None
        link = link or (a["href"] if a else None)
    return clean(" ".join(bits)) or None, link


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body or s
    for t in main(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None  # on one line
    hl = highlights(main)
    if not name or not hl:
        return None, page_text
    kind_p = h1.find_next("p") if h1 else None
    kind = (clean(kind_p.get_text(" ", strip=True)) or "") if kind_p else ""
    kind = kind if re.match(r"^An? [\w -]{3,40}(scholarship|prize|award|grant|fellowship|bursary)$", kind, re.I) else ""
    how, apply_link = section_text(main, "how to apply")
    benefits, _ = section_text(main, "benefits")
    elig, _ = section_text(main, "who's eligible")
    if not elig:
        elig, _ = section_text(main, "who’s eligible")
    value, _ = hl.get("value", ("", []))
    who_text, who = hl.get("eligibility", ("", []))
    opens = parse_date(hl.get("open date", ("", []))[0])  # "29/05/2026" (day first) or "8 December 2025"
    close_raw = hl.get("close date", ("", []))[0]
    closes = parse_date(close_raw)
    rolling = bool(re.search(r"ongoing|open all year|year[- ]round|no closing|rolling", f"{close_raw} {hl.get('open date', ('', []))[0]}", re.I))
    line, lo, hi, cur = money_line(value, "AUD", dollar="AUD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    # bullets joined with semicolons, so what's quoted from one stops at its end
    words = " ".join(x for x in ["; ".join(who) + "." if who else who_text, elig, benefits] if x)
    dom, intl = audience(words, "AU")
    # the highlights say it plainly in a bullet ("Domestic students", "International students studying ..."), or who's eligible
    # does ("be a domestic student"); both named means open to both
    said_dom = any(re.match(r"^domestic (students?|applicants?|candidates?)\b", b, re.I) for b in who) or \
        bool(re.search(r"\b(be|are) (a |an )?domestic (students?|applicants?|candidates?)\b", elig or "", re.I))
    said_int = any(re.match(r"^international (students?|applicants?|candidates?)\b", b, re.I) for b in who) or \
        bool(re.search(r"\b(be|are) (an )?international (students?|applicants?|candidates?)\b", elig or "", re.I))
    if said_dom or said_int:
        dom, intl = (said_dom and not said_int), said_int
    if ATSI_ONLY.search(words):
        dom, intl = True, False
    levels = sorted(set(levels_in(f"{kind} {who_text}")) - {"vocational", "language"}) or sorted(set(levels_in(f"{name} {elig or ''}")) - {"vocational", "language"})
    if re.search(r"\bresearch scholarship\b", kind, re.I) and not levels:
        levels = ["phd"]
    who_match = next((m for m in RESTRICT.finditer(words) if not preferred(words, m.start())), None)
    stage = "entrance" if re.search(r"\b(commencing|offer of admission|unconditional offer|first[- ]year|starting)\b", words, re.I) else None
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": close_raw if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/scholarships/", 1)[-1].replace(".html", ""), name=name, url=url, apply_url=apply_link or url, source_url=url,
        sponsor=INSTITUTION, provider_type="university", provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {who_text}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        category=category_of(name, default="") or category_of(f"{kind} {name}"), amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None,
        opens_on=opens if opens and opens > TODAY.isoformat() else None, deadline=closes,
        deadlines=[{"date": closes, "label": "Applications close"}] if closes else [], rolling=rolling,
        application_mode="direct" if apply_link else "via_university", requirements=requirements_in(words),
        description=clean(" ".join(x for x in [benefits] if x)) or None, eligibility=clean(" ".join(x for x in [who_text, elig] if x)) or None,
        language="en",
        details={k: v for k, v in {"kind": kind or None, "who": who or None, "how_to_apply": how, "close_date_text": close_raw or None,
                                   "stage": stage, "restricted_to": clean(who_match.group(0))[:300] if who_match else None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    sitemap = f.get(f"{BASE}/corporate/sitemap.xml")
    urls = sorted({u.strip() for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", sitemap) if PAGE.match(u.strip())})
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected = [], []
    for i, url in enumerate(urls[:limit] if limit else urls, 1):
        ref = url.rsplit("/scholarships/", 1)[-1].replace(".html", "")
        try:
            html = f.get(url, redirects=False)
        except HTTPError as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        except Blocked as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [f"robots.txt: {e}"]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a scholarship page (no highlights table)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 100 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Brunel University of London's scholarships, discounts and PhD studentships: every page in the site's sitemap under
www.brunel.ac.uk/scholarships/<award> (read from its summary block: status, level, value, how to apply; and its award
details and eligibility) and /research/research-degrees/phd-studentships/<project> (read from its side panel: who it's
available to and the application deadline, written month/day/year; its eligibility and how to apply). A studentship is
one funded project, so one whose deadline passed more than a year ago is left out. robots.txt has no rule for these
pages and sets no crawl-delay.
Usage: python3 -I src_brunel.py [max_pages]
"""
import os
import re
import sys
import urllib.parse
from datetime import timedelta

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "brunel"
BASE = "https://www.brunel.ac.uk"
INSTITUTION = "Brunel University of London"
META = {"name": "Brunel University of London's scholarships, discounts and PhD studentships", "url": f"{BASE}/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award and studentship page in the sitemap (studentships "
                 "whose deadline passed more than a year ago are left out)"}
SCHOLARSHIP = re.compile(r"^https://www\.brunel\.ac\.uk/scholarships/(?!discounts$|doctoral-researcher-|.*terms-and-conditions$)[^/]+$")
STUDENTSHIP = re.compile(r"^https://www\.brunel\.ac\.uk/research/research-degrees/phd-studentships/[^/]+$")
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "postgraduate taught": "master", "postgraduate research": "phd",
         "phd": "phd", "foundation": "bachelor"}
OLD = (TODAY - timedelta(days=365)).isoformat()


def feature_block(main):
    """the summary under the title: one line per icon (status, level, value, how to apply, deadline)."""
    out = {}
    for div in main.select("div.featureBlock div[class*=show-for]"):
        icon = div.find("i")
        text = clean(div.get_text(" ", strip=True))
        if not icon or not text:
            continue
        cls = " ".join(icon.get("class") or [])
        key = ("status" if "circle" in cls else "level" if "book" in cls else "value" if "coins" in cls else
               "application" if "wpforms" in cls else "deadline" if "calendar" in cls or "clock" in cls else cls)
        out.setdefault(key, text)
    return out


def section_text(main, title):
    """the text after <h2>title</h2> up to the next h2, list items ending in semicolons."""
    h = next((x for x in main.find_all("h2") if (clean(x.get_text(" ", strip=True)) or "").lower() == title), None)
    if not h:
        return None
    parts = []
    for sib in h.find_next_siblings():
        if sib.name == "h2":
            break
        items = sib.find_all("li")
        parts.append(sib.get_text(" ", strip=True) if not items else
                     " ".join(x.get_text(" ", strip=True) + ";" for x in items))
    return clean(" ".join(parts))


def labelled(text, label):
    """'Value: 15% discount ... How many: Unlimited ...' -> the words after one label, up to the next label."""
    m = re.search(rf"{label}\s*:\s*(.+?)(?=\s(?:Value|How many|Application process|Deadline|Eligibility|Duration)\s*:|$)", text or "", re.I)
    return clean(m.group(1)) if m else None


def convert_scholarship(url, main, page_text, name):
    fb = feature_block(main)
    art = main.select_one("article.mainArticle")
    body = clean(art.get_text(" ", strip=True)) if art else ""
    details = section_text(main, "award details") or body
    elig = section_text(main, "eligibility")
    value = labelled(details, "Value") or fb.get("value") or ""
    money = without_thresholds(value)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", money) else (None, None, None, None)
    status_text = fb.get("status") or ""
    shut = bool(re.search(r"closed", status_text, re.I))
    levels = sorted({v for part in re.split(r",\s*", (fb.get("level") or "").lower()) for k, v in LEVEL.items() if part.strip() == k}) \
        or sorted(set(levels_in(name)) - {"language", "vocational"})
    words = " ".join(x for x in [details, elig] if x)
    said = re.search(r"(?:closing date|deadline)[^.]{0,60}?(\d{1,2}(?:st|nd|rd|th)?\s+[A-Z][a-z]+\s+20\d\d)", body)
    raw_deadline = labelled(details, "Deadline") or fb.get("deadline") or (said.group(1) if said else "")
    closes = parse_date(raw_deadline)
    automatic = bool(re.search(r"automatically considered|no application|does not require an application|applied automatically", f"{fb.get('application') or ''} {words}", re.I))
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"\bdiscount\b", f"{name} {value}", re.I):
        category = "tuition_discount"
    elif re.search(r"fee waiver", name, re.I):
        category = "fee_waiver"
    dom, intl = audience(words, "GB")
    external = bool(re.search(r"external", url))
    lead = main.select_one("article.mainArticle > strong") or main.select_one("article.mainArticle p")
    lead = clean(lead.get_text(" ", strip=True)) if lead else None
    quote = re.search(r"\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+20\d\d|\d{1,2}/\d{1,2}/20\d\d", raw_deadline)
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None,
                                  "deadline": (quote.group(0) if quote else raw_deadline) if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=None if external else INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {lead or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig or ''}", "GB"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=lead, eligibility=elig, language="en",
        details={k: v for k, v in {"summary": fb or None, "how_many": labelled(details, "How many"),
                                   "how_to_apply": labelled(details, "Application process"),
                                   "restricted_to": group_limit(name, elig or "")}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )


def convert_studentship(url, main, page_text, name):
    meta = {}
    for d in main.select("div.studentship-meta"):
        st = d.find("strong")
        if st:
            k = (clean(st.get_text(" ", strip=True)) or "").rstrip(":").strip().lower()
            meta[k] = clean(d.get_text(" ", strip=True).replace(st.get_text(" ", strip=True), "", 1)) or ""
    if not meta:
        return None
    elig_box = main.select_one("div.studentship-eligibility")
    elig = clean(elig_box.get_text(" ", strip=True)) if elig_box else None
    elig = re.sub(r"^Eligibility\s+", "", elig or "") or None
    how_h = next((x for x in main.find_all("h2") if (clean(x.get_text(" ", strip=True)) or "").lower() == "how to apply"), None)
    how = clean(how_h.parent.get_text(" ", strip=True)) if how_h else None
    how = re.sub(r"^How to apply\s+", "", how or "") or None
    raw_deadline = meta.get("application deadline") or ""
    closes = parse_date(raw_deadline, month_first=True)
    who = meta.get("available to") or ""
    intl = bool(re.search(r"international|\beu\b", who, re.I))  # EU applicants pay overseas fees (unless settled), so they count as international
    dom = bool(re.search(r"home", who, re.I)) and not intl
    intro = next((clean(p.get_text(" ", strip=True)) for p in main.select("p") if len(p.get_text(strip=True)) > 120), None)
    money_text = " ".join(x for x in [elig, how, intro] if x)
    stipend = re.search(r"(?:stipend|bursary|salary)[^.;]{0,80}?£\s?\d[\d,]*(?:\.\d+)?[^.;]{0,30}", money_text, re.I)
    line, lo, hi, cur = money_line(without_thresholds(stipend.group(0)), "GBP") if stipend else (None, None, None, None)
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(how or "") if EMAIL.fullmatch(e.rstrip("."))})[:3]
    apply_link = next((urllib.parse.urljoin(url, a["href"]) for a in main.select("a.apply-here[href], .apply-here a[href]")
                       if re.match(r"^https?://", urllib.parse.urljoin(url, a["href"]))), None)
    evidence = {k: v for k, v in {"name": name, "deadline": raw_deadline if closes else None,
                                  "amount": stipend.group(0) if (lo or hi) else None}.items() if v}
    return record(
        SOURCE, "phd-studentships/" + url.rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url,
        sponsor=INSTITUTION, provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"],
        levels=["phd"], fields=sorted(set(fields_in(f"{name} {intro or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        category="studentship", full_funding=None, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(stipend.group(0)) if (lo or hi) else None, amount_note=clean(stipend.group(0)) if stipend else None,
        deadline=closes, deadlines=[{"date": closes, "label": "Application deadline"}] if closes else [], application_mode="direct",
        requirements=requirements_in(" ".join(x for x in [elig, how] if x)), description=intro, eligibility=elig,
        contact_emails=emails, language="en",
        details={k: v for k, v in {"available_to": who or None, "supervisors": meta.get("supervisor") or meta.get("supervisor s"),
                                   "how_to_apply": how[:1500] if how else None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text
    if STUDENTSHIP.match(url):
        return convert_studentship(url, main, page_text, name), page_text
    if not main.select("div.featureBlock"):
        return None, page_text
    return convert_scholarship(url, main, page_text, name), page_text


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
            urls |= {u for u in locs if SCHOLARSHIP.match(u) or STUDENTSHIP.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} award and studentship pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rsplit("/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no summary)"]})
            continue
        if r["category"] == "studentship" and r.get("deadline") and r["deadline"] < OLD:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": [f"an old studentship (deadline {r['deadline']})"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

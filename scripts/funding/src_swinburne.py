"""Swinburne University of Technology's scholarships (www.swinburne.edu.au/courses/scholarships/<award>/): every award page in
the site's sitemap, read from its "Key information" panel (benefit amount, eligible citizenship, student type, level of
study, study area, number available), its summary, value, eligibility and enrolment criteria, study areas and opening and
closing dates. The scholarships index, the application guide, the international overview and the conditions page are not
awards. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_swinburne.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "swinburne"
BASE = "https://www.swinburne.edu.au"
INSTITUTION = "Swinburne University of Technology"
META = {"name": "Swinburne University of Technology's scholarships", "url": f"{BASE}/courses/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap"}
PAGE = re.compile(r"^https://www\.swinburne\.edu\.au/courses/scholarships/(?!guide/|international-scholarships/|scholarship-conditions/)[^/]+/$")
LEVEL = [(r"vocational|\bVE\b|\bVET\b|TAFE|certificate|diploma", "vocational"), (r"undergraduate|bachelor", "bachelor"),
         (r"postgraduate|master", "master"), (r"higher degree by research|\bHDR\b|research|doctor|phd", "phd"),
         (r"ELICOS|English language", "language"), (r"secondary|school", "school")]
# who an award is for, from its own words; Australia's own Indigenous students are domestic students
AU_GROUP = re.compile(r"\b(care leavers?|care[- ]experienced|out[- ]of[- ]home care|estranged|asylum seekers?|refugees?|women|female|"
                      r"disabilit\w*|disabled|aboriginal|torres strait|indigenous|first nations|"
                      r"(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
ATSI = re.compile(r"\b(aboriginal|torres strait|indigenous|first nations)\b", re.I)
PLACE = re.compile(r"\b(?:students?|applicants?|candidates?) (?:from|who (?:are|have been) (?:from|living in)|living in|residing in) "
                   r"(?:a |an )?(?:rural|regional|remote|low[- ]socio-?economic)[^.;]{0,100}", re.I)



def own_text(el):
    """an item's own words, without the items nested in it (they are read as items of their own)."""
    return clean(" ".join(str(t) for t in el.find_all(string=True) if t.find_parent(["li", "p"]) is el)) or ""

def facts(s):
    """the Key information panel: <div class="scholarship-benefits__item"><h3>Label</h3><p><span>value</span>
    <span>extra</span></p></div>"""
    out = {}
    for item in s.select("div.scholarship-benefits__item"):
        h = item.find("h3")
        if not h:
            continue
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        sub = item.select_one(".scholarship-benefits__item--subtitle")
        extra = item.select_one(".scholarship-benefits__item--extra")
        value = clean(sub.get_text(" ", strip=True)) if sub else clean(item.get_text(" ", strip=True).replace(h.get_text(" ", strip=True), "", 1))
        out[label] = value or ""
        if extra and label == "benefit amount":  # elsewhere the extra line repeats the value
            out[label + " (extra)"] = clean(extra.get_text(" ", strip=True)) or ""
    return out


def fields(s):
    """<section class="cmp-scholarship-fragment-field"><div class="..__title">Title</div><div class="..__content">...</div>, list
    items ending in semicolons so a quote stops at the end of its item."""
    out, links = {}, []
    for sec in s.select("section.cmp-scholarship-fragment-field"):
        t = sec.select_one(".cmp-scholarship-fragment-field__title")
        c = sec.select_one(".cmp-scholarship-fragment-field__content")
        if not t or not c:
            continue
        title = (clean(t.get_text(" ", strip=True)) or "").lower()
        parts = [own_text(x) + (";" if x.name == "li" else "") for x in c.find_all(["p", "li"]) if own_text(x)]
        text = clean(" ".join(parts)) or clean(c.get_text(" ", strip=True))
        if text and title not in out:
            out[title] = text
        for a in c.find_all("a", href=True):
            links.append((clean(a.get_text(" ", strip=True)) or "", a["href"].strip()))
    return out, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = s.select_one("h1.scholarship-details__title") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(s)
    if not name or not f:
        return None, page_text
    sec, links = fields(s)
    summary = sec.get("summary") or ""
    elig = " ".join(x for x in [sec.get("eligibility"), sec.get("enrolment criteria")] if x) or None
    select = sec.get("selection criteria")
    value = f.get("benefit amount") or ""
    extra = f.get("benefit amount (extra)") or ""
    value_text = sec.get("value") or ""
    amount_text = without_thresholds(f"{value} {extra}")
    line, lo, hi, cur = money_line(amount_text, "AUD", dollar="AUD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    if lo is None and re.search(r"\$\s?\d", value_text):
        line, lo, hi, cur = money_line(without_thresholds(value_text), "AUD", dollar="AUD")
        value = value_text if lo is not None else value
    citizenship = f.get("eligible citizenship") or ""
    words = " ".join(x for x in [summary, elig, select] if x)
    dom, intl = audience(f"{citizenship}. {words}", "AU")
    if citizenship:
        intl = bool(re.search(r"international|overseas|student visa", citizenship, re.I))
        dom = bool(re.search(r"australian|permanent resident|new zealand|humanitarian|protection|bridging", citizenship, re.I)) and not intl
    shown = f.get("eligible level of study") or ""
    levels = sorted({lv for part in re.split(r",\s*", shown) for rx, lv in LEVEL if re.search(rx, part, re.I)})
    if re.search(r"\+\s?\d+ more", shown):  # the panel shows the first few levels only
        levels = sorted(set(levels) | (set(levels_in(sec.get("enrolment criteria") or "")) - {"language"}))
    if not levels:
        levels = sorted(set(levels_in(f"{name} {elig or ''}")))
    area = sec.get("study areas") or f.get("study area") or ""
    study_fields = sorted(set(fields_in(f"{name} {area}"))) or ["any"]
    closes_raw = sec.get("closing date") or ""
    opens_raw = sec.get("opening date") or ""
    badge = s.select_one(".scholarship-details__status-badge")
    badge = (clean(badge.get_text(" ", strip=True)) or "").lower() if badge else ""
    closes = parse_date(closes_raw)
    opens = parse_date(opens_raw)
    limit = group_limit(name, elig or summary, words=AU_GROUP)
    if not limit and re.search(r"protection|bridging|humanitarian", citizenship, re.I):  # people seeking asylum in Australia
        limit = f"holders of a {citizenship} (eligible citizenship)"
    if not limit:
        m = PLACE.search(elig or "")
        limit = clean(m.group(0)) if m else None
    if limit and ATSI.search(limit):  # an award only for Aboriginal and Torres Strait Islander students is a domestic award
        dom, intl = True, False
    focus = [clean(li.get_text(" ", strip=True)) for li in s.select(".scholarship-details__focus li")]
    automatic = bool(re.search(r"no application (is )?(required|needed)|automatically (considered|assessed|awarded|offered)|you do not need to apply",
                               f"{words} {sec.get('how to apply') or ''}", re.I))
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.search(r"\bapply\b|application form", text, re.I) and re.match(r"^https?://[^\s]+$", href) and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(" ".join(sec.values())) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"\bprize\b", name, re.I):
        category = "prize"
    elif re.search(r"fee waiver", f"{value} {extra}", re.I):
        category = "fee_waiver"
    elif re.search(r"\bdiscount\b|\breduction\b", f"{value} {extra}", re.I):
        category = "tuition_discount"
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": closes_raw if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels, fields=study_fields,
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities_in(f"{name}. {elig or ''}", "AU"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(f"{value} {extra}") if (lo or hi) else None,
        amount_note=clean(f"{value} {extra}") or None, opens_on=opens if opens and opens > TODAY.isoformat() else None, deadline=closes,
        deadlines=[{"date": closes, "label": "Closing date"}] if closes else [], status="closed" if badge == "closed" else None,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=summary[:600] or None,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": f, "selection_criteria": select, "study_areas": area or None, "focus": focus or None,
                                   "status_badge": badge or None, "restricted_to": limit}.items() if v},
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
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no Key information panel)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:  # the same award on a second page: one is kept
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

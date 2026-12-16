"""The University of Southern Queensland's scholarships (www.unisq.edu.au/scholarships/<award>): every scholarship page in the
site's sitemap, read from its introduction and its sections (value, eligibility and conditions, selection criteria, how to
apply, closing date, further information). The two scholarship finders (/scholarships/future-students and /current-students)
tag each award with its student type (domestic, international), study level and categories, and those tags are used where
a page lists. The external-scholarships page (other organisations' awards, a line each) and the finders themselves are not
awards. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_unisq.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "unisq"
BASE = "https://www.unisq.edu.au"
INSTITUTION = "University of Southern Queensland"
META = {"name": "The University of Southern Queensland's scholarships", "url": f"{BASE}/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap, with the scholarship finders' tags"}
PAGE = re.compile(r"^https://www\.unisq\.edu\.au/scholarships/(?!future-students$|current-students$|external$)[^/]+$")
FINDERS = [f"{BASE}/scholarships/future-students", f"{BASE}/scholarships/current-students"]
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "research": "phd"}
AU_GROUP = re.compile(r"\b(care leavers?|care[- ]experienced|out[- ]of[- ]home care|estranged|asylum seekers?|refugees?|women|female|"
                      r"disabilit\w*|disabled|aboriginal|torres strait|indigenous|first nations|incarcerated|"
                      r"(?:son|daughter|child|children|dependant|dependent|grandchild|grandchildren|descendant)s? of)\b", re.I)
# "meet at least one of the following": a place or a group is one way in, not the only one
ALT = re.compile(r"\b((at least|any) one of the following|one or more of the following|(meet|satisfy|fulfil) one of the following|any of the following)\b", re.I)
ATSI = re.compile(r"\b(aboriginal|torres strait|indigenous|first nations)\b", re.I)
PLACE = re.compile(r"\b(?:(?:students?|applicants?|candidates?) (?:from|who (?:are|have been) (?:from|living in)|living in|residing in) "
                   r"(?:a |an )?(?:rural|regional|remote|low[- ]socio-?economic)[^.;]{0,100}|"
                   r"be from (?:a |an )?(?:regional|rural|remote)[^.;]{0,100}|have a connection to one of the following[^.;]{0,80}|"
                   r"(?:be a |be an )?(?:permanent )?(?:residents?|reside|residing|live|living|lived|grown up)\s+(?:of|in|within)\s*,?\s+"
                   r"(?:or [^,;]{0,40}?from,?\s+)?(?!Australia\b)(?:one of the following[^.;]{0,80}|(?:the\s+)?[A-Z][\w'-]+(?:\s+[A-Z][\w'-]+){0,5}[^.;]{0,80}))")



def own_text(el):
    """an item's own words, without the items nested in it (they are read as items of their own)."""
    return clean(" ".join(str(t) for t in el.find_all(string=True) if t.find_parent(["li", "p"]) is el)) or ""

def finder_tags(f):
    """each award's tags in the scholarship finders: {path: {"type": [...], "level": [...], "category": [...], "closes": text}}."""
    out = {}
    for page in FINDERS:
        try:
            s = BeautifulSoup(f.get(page), "lxml")
        except (HTTPError, Blocked):
            continue
        names = {}
        for sel in s.select("select.js-scholarship-dropdown, select"):
            group = (sel.get("aria-label") or "").lower()
            for o in sel.find_all("option"):
                if o.get("value", "").startswith("{"):
                    names[o["value"]] = (group, clean(o.get_text(" ", strip=True)))
        for el in s.find_all(attrs={"value": re.compile(r"^\{[0-9A-F-]{36}\}$")}):  # checkboxes, labelled by the text after them
            if el["value"] not in names:
                names[el["value"]] = ("scholarship categories", clean(str(el.find_next(string=True))))
        for res in s.select("div.c-scholarship-filter__result"):
            a = res.find("a", href=True)
            if not a:
                continue
            path = urllib.parse.urlsplit(urllib.parse.urljoin(BASE, a["href"])).path.rstrip("/")
            tags = out.setdefault(path, {"type": set(), "level": set(), "category": set(), "closes": None})
            for t in (res.get("data-tags") or "").split("|"):
                group, label = names.get(t, ("", ""))
                key = "type" if "student type" in group else "level" if "level" in group else "category" if label else None
                if key:
                    tags[key].add(label)
            for info in res.select(".c-scholarship-filter__result-info"):
                text = clean(info.get_text(" ", strip=True)) or ""
                if text.lower().startswith("closing date"):
                    tags["closes"] = text.split(":", 1)[-1].strip()
    return out


def sections(box):
    """the page's accordion sections: <span class="o-glyph-button__label">Title</span> ... <div class="c-accordion__content">."""
    out, links = {}, []
    for acc in box.select("div.c-accordion"):
        lab = acc.select_one("span.o-glyph-button__label")
        body = acc.select_one("div.c-accordion__content")
        if not lab or not body:
            continue
        title = (clean(lab.get_text(" ", strip=True)) or "").lower()
        parts = [own_text(x) + (";" if x.name == "li" else "") for x in body.find_all(["p", "li"]) if own_text(x)]
        text = clean(" ".join(parts)) if parts else clean(body.get_text(" ", strip=True))
        if text and title not in out:
            out[title] = text
        for a in body.find_all("a", href=True):
            links.append((clean(a.get_text(" ", strip=True)) or "", a["href"].strip()))
    return out, links


def convert(url, html, tags=None):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    box = s.select_one("div.c-scholarship")
    h1 = s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name or not box:
        return None, page_text
    sec, links = sections(box)
    if not sec:
        return None, page_text
    first = box.select_one("div.c-accordion")
    intro_parts = []
    for p in box.find_all(["p", "li"]):
        if first and p.find_parent("div", class_="c-accordion"):
            continue
        if not p.find(["p", "li"]):
            intro_parts.append(p.get_text(" ", strip=True))
    intro = clean(" ".join(intro_parts)) or ""
    value = sec.get("value") or ""
    elig = sec.get("eligibility and conditions") or sec.get("eligibility")
    select = sec.get("selection criteria")
    how = sec.get("how to apply")
    further = sec.get("further information") or ""
    line, lo, hi, cur = money_line(without_thresholds(value), "AUD", dollar="AUD") if re.search(r"\$\s?\d", value) else (None, None, None, None)
    tags = tags or {}
    words = " ".join(x for x in [intro, elig, select] if x)
    dom, intl = audience(words, "AU")
    said_dom = bool(re.search(r"\b(be|are) (a |an )?domestic (students?|applicants?)\b|\bdomestic students? only\b", f"{intro} {elig or ''}", re.I))
    said_int = bool(re.search(r"\b(be|are) (an )?international (students?|applicants?)\b|\binternational students? only\b", f"{intro} {elig or ''}", re.I))
    if tags.get("type"):  # the finder's student type
        said_dom, said_int = "Domestic" in tags["type"], "International" in tags["type"]
    if said_dom or said_int:
        dom, intl = (said_dom and not said_int), said_int
    levels = sorted({LEVEL[x.lower()] for x in tags.get("level", ()) if x.lower() in LEVEL})
    if not levels:
        levels = sorted(set(levels_in(f"{name} {intro} {elig or ''}")) - {"language"})
    if re.search(r"\bHDR\b|\bPhD\b|higher degree by research|doctor of philosophy", name) and not levels:
        levels = ["phd"]
    cats = sorted(tags.get("category", ()))
    study_fields = sorted(set(fields_in(" ".join([name] + [c for c in cats if c not in ("Equity", "Indigenous Students")])))) or ["any"]
    closes_raw = sec.get("closing date") or tags.get("closes") or ""
    closes = parse_date(closes_raw)
    shut = bool(re.search(r"(applications?|scholarships?) (are|is|have) (now )?closed|not (currently )?open", closes_raw, re.I))
    limit = group_limit(name, elig or intro, words=AU_GROUP)
    place = PLACE.search(elig or "") if not ALT.search(elig or "") else None
    if place and (not limit or re.search(r"\b(Shire|Regional|City) Council\b", limit)):  # "Cherbourg Aboriginal Shire Council" is a place
        limit = clean(place.group(0))
    if limit and ATSI.search(limit):  # an award only for Aboriginal and Torres Strait Islander students is a domestic award
        dom, intl = True, False
    automatic = bool(re.search(r"no application (is )?(required|needed)|automatically (considered|assessed|awarded|offered)|you do not need to apply|"
                               r"no need to apply", f"{intro} {how or ''}", re.I))
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.search(r"application management system|\bapply\b|application form", text, re.I) and re.match(r"^https?://[^\s]+$", href) \
                and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(further) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"\b(HDR|PhD) Scholarship\b|^HDR Scholarship:", name) and re.search(r"stipend", value, re.I):
        category = "scholarship"
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None,
                                  "deadline": closes_raw if closes and sec.get("closing date") else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels, fields=study_fields,
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities_in(f"{name}. {elig or ''}", "AU"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Closing date"}] if closes else [],
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=intro[:600] or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"selection_criteria": select, "how_to_apply": how, "finder_tags": {k2: sorted(v2) for k2, v2 in tags.items()
                                                                                                     if k2 != "closes" and v2} or None,
                                   "closing_date_text": closes_raw or None, "restricted_to": limit}.items() if v},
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
    tags = finder_tags(f)
    print(f"sitemap: {len(urls)} scholarship pages; the finders tag {len(tags)}", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html, tags.get(urllib.parse.urlsplit(url).path.rstrip("/")))
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no scholarship sections)"]})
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

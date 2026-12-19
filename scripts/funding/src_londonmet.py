"""London Metropolitan University's scholarships (www.londonmet.ac.uk/applying/funding-your-studies/scholarships/<award>/): every
page under the scholarships section in the site's sitemap. An award page has an "At a glance" table (maximum value, who it is open
to, level of study, deadline) and sections (eligibility, value, how to apply); it is read from those. The index page, archives of
past applications, a page with no award details and Chevening (a partner scheme collected from its own source) are left out.
robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_londonmet.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, sections, without_thresholds, write)

SOURCE = "londonmet"
BASE = "https://www.londonmet.ac.uk"
ROOT = f"{BASE}/applying/funding-your-studies/scholarships/"
INSTITUTION = "London Metropolitan University"
META = {"name": "London Metropolitan University's scholarships", "url": ROOT, "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every page of the scholarships section in the sitemap (the index, archives and partner schemes are left out)"}
PAGE = re.compile(r"^https://www\.londonmet\.ac\.uk/applying/funding-your-studies/scholarships/(?:[^/?#]+/)*$")
PARTNER = re.compile(r"\b(chevening|commonwealth|great scholarships?|fulbright)\b", re.I)
DEADLINE = re.compile(r"\b(deadline|closing date|closes?|apply by|submitted by|no later than)\b", re.I)
CLOSED = re.compile(r"\b(applications?|scheme) (is|are) (now |currently )?closed\b", re.I)


def limit_of(name, text):
    """who the award is limited to, from its own words; examples in brackets and what follows a preference are not a limit."""
    text = re.sub(r"\((?:for example|e\.g\.|such as|including|i\.e\.)[^)]*\)", " ", text or "")
    return group_limit(name, re.split(r"\b(?:priority|preference|prefer\w*|encouraged to apply|emphasis on)\b", text, maxsplit=1, flags=re.I)[0])


def citizenships(text):
    """the countries named as the citizenship an award needs ("Hold citizenship from either China, Japan and Taiwan", "Hold Canadian
    citizenship", "citizenship from Norway"); a region ("a Latin American country") names none."""
    found = set()
    for s in re.split(r"(?<=[.;])\s+|\n+", text or ""):
        m = re.search(r"\bcitizenship\s+(?:from|of)\s+(?:either\s+|a country within\s+)?(.+)$", s, re.I)
        if m:
            codes = [iso(re.sub(r"^(the)\s+", "", p.strip(" .;"), flags=re.I)) for p in re.split(r"\s*,\s*(?:and\s+)?|\s+(?:and|or)\s+", m.group(1)) if p.strip(" .;")]
            if codes and all(codes):
                found.update(codes)
        for m in re.finditer(r"\b(?:hold|holds|have|with)\s+(?:a\s+)?((?:[A-Za-z]+\s+){0,2}[A-Za-z]+)\s+citizenship", s, re.I):
            words = m.group(1).split()
            c = next((iso(" ".join(words[i:])) for i in range(len(words)) if iso(" ".join(words[i:]))), None)
            if c:
                found.add(c)
        for m in re.finditer(r"\bhold\s+(UK|British)\s+citizenship", s, re.I):
            found.add("GB")
    return sorted(found)


def facts(main):
    """the "At a glance" table: label -> value."""
    out = {}
    for tr in main.find_all("tr"):
        tds = tr.find_all(["td", "th"])
        if len(tds) == 2:
            k = (clean(tds[0].get_text(" ", strip=True)) or "").rstrip(":").lower()
            v = clean(tds[1].get_text(" ", strip=True)) or ""
            if k and k not in out:
                out[k] = v
    return out


def get_page(f, url):
    """one page, following a redirect only one hop and only within the same site."""
    try:
        return f.get(url, redirects=False)
    except HTTPError as e:
        if 300 <= e.status < 400 and e.location and urllib.parse.urlsplit(e.location).netloc == urllib.parse.urlsplit(url).netloc:
            return f.get(e.location, redirects=False)
        raise


def convert(url, html):
    """-> (record or None, page_text, why not)"""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    main = s.select_one("div.page-content-wrapper") or s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    heads = s.find_all("h1")
    name = clean(re.sub(r"^(Scholarships\s*)+", "", re.sub(r"\s+", " ", heads[-1].get_text(" ", strip=True)))) if heads else None
    full_page = clean(s.get_text(" ", strip=True)) or ""
    if url.rstrip("/") + "/" == ROOT:
        return None, full_page, "the index page of all scholarships, not an award"
    if re.search(r"/archive", url):
        return None, full_page, "an archive of past applications"
    if not name:
        return None, full_page, "no title"
    if PARTNER.search(name):
        return None, full_page, "a partner scheme collected from its own source"
    f = facts(s)
    secs = sections(main, levels=("h2", "h3"))
    body = clean(" ".join(t for _, t in secs if t)) or ""
    has_money = bool(re.search(r"£\s?\d", body))
    if not f and re.search(r"\bArchive\b", full_page) and not has_money:
        return None, full_page, "past cohorts only, no open call (archive)"
    if not f and len(body) < 300 and not has_money:
        return None, full_page, "no award details on the page"
    value = f.get("maximum value") or ""
    if re.search(r"\bin total\b", value) and re.search(r"per (academic )?year", value):  # "Up to £22,000 in total for a 4-year course (£5,500 per academic year)"
        value = next((x for x in re.findall(r"£\s?[\d,]+\s+(?:tuition fee reduction )?per (?:academic )?year", value)), value)
    first = value if re.search(r"£\s?\d", value) else ""
    if not first and not value:  # no "maximum value" at all: the first sentence of the text that gives an amount
        first = next((x for _, tx in secs for ln in (tx or "").split("\n") for x in re.split(r"(?<=[.!?])\s+", ln)
                      if re.search(r"£\s?\d", without_thresholds(x)) and not re.search(r"\bfees?\b[^.]{0,30}:", x) and not re.search(r"\bdeposit\b", x, re.I)), "")
    line, lo, hi, cur = money_line(without_thresholds(first), "GBP") if first else (None, None, None, None)
    sec = {(h or "").lower(): (t or "") for h, t in secs if h}
    elig = next((t.replace("\n", "; ") for h, t in sec.items() if re.search(r"eligib", h)), None)
    how = next((t.replace("\n", " ") for h, t in sec.items() if re.search(r"how to apply|application process", h)), None)
    if not elig or not how:  # some pages keep these in accordions with no heading tags: read them from the lines of text
        text_lines = [x for x in (clean(l) for l in main.get_text("\n", strip=True).split("\n")) if x]
        stop = re.compile(r"^(eligibility|application process|how to apply|selection criteria|special conditions|restrictions|key deadlines|deadlines|scholarship value|contact|disclaimer|at a glance)\b", re.I)

        def block(rx):
            for i, x in enumerate(text_lines):
                if len(x) < 60 and re.match(rx, x, re.I):
                    j = i + 1
                    while j < len(text_lines) and not (len(text_lines[j]) < 60 and stop.match(text_lines[j])):
                        j += 1
                    return "; ".join(text_lines[i + 1:j]) or None
        elig = elig or block(r"eligibility")
        how = how or block(r"(application process|how to apply)")
    open_to = f.get("open to") or ""
    raw_deadline = f.get("deadline to apply") or ""
    closes = parse_date(raw_deadline)
    dl = None
    if not closes:
        dl = next((x for x in re.split(r"(?<=[.!?])\s+|\n+", body) if DEADLINE.search(x) and parse_date(x)), None)
        closes = parse_date(dl) if dl else None
    words = " ".join(x for x in [open_to, elig, how] if x)
    dom, intl = audience(words, "GB")
    if dom is None and re.match(r"^uk students?\b", open_to, re.I):
        dom, intl = True, False
    elif dom is None and re.search(r"\binternational\b", open_to or words[:600], re.I) and not re.search(r"\bnot\b[^.]{0,40}\binternational\b", words, re.I):
        dom, intl = False, True
    levels_text = f.get("studying at level") or ""
    levels = (sorted(set(levels_in(levels_text)) - {"language", "vocational"}) or sorted(set(levels_in(name)) - {"language", "vocational"})
              or sorted(set(levels_in(elig or "")) - {"language", "vocational"}))
    automatic = bool(re.search(r"no separate application|automatically (be )?(applied|considered|assessed|awarded)", words + " " + body, re.I))
    category = category_of(name, default="") or category_of(f"{name} {first}") or "scholarship"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(body) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    status = "closed" if (not closes and CLOSED.search(body)) else None
    countries = citizenships(f"{open_to}\n{(elig or '').replace('; ', chr(10))}") or nationalities_in(f"{name}. {open_to}", "GB")
    evidence = {k: v for k, v in {"name": name, "amount": first if (lo or hi) else None,
                                  "deadline": (raw_deadline if parse_date(raw_deadline) else dl) if closes else None}.items() if v}
    r = record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(name))) or ["any"], domestic_only=dom, intl_eligible=intl, nationalities=countries, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(first) if (lo or hi) else None,
        amount_note=(clean(first) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline to apply"}] if closes else [],
        status=status, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=body[:700] or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"at_a_glance": f, "how_to_apply": (how or "")[:1500] or None,
                                   "restricted_to": limit_of(name, f"{open_to}; {elig or ''}") or group_limit(name, "", re.compile(r"\bsanctuary\b", re.I))}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )
    return r, full_page, None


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
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").replace(ROOT.rstrip("/"), "").strip("/") or "scholarships"
        try:
            html = get_page(f, url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text, why = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": [why]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

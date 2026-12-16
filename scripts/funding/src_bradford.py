"""The University of Bradford's scholarships (www.bradford.ac.uk/scholarships/<award>): every award page in the site's
sitemap, read from its facts (attendance, who it's available for, entry year, study level, the date to apply by, how many
are available) and its overview, eligibility and how-to-apply text. A page the site marks "no longer available" (a past
academic year, kept online for information) is left out. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_bradford.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "bradford"
BASE = "https://www.bradford.ac.uk"
INSTITUTION = "University of Bradford"
META = {"name": "The University of Bradford's scholarships", "url": f"{BASE}/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap (pages marked no longer available are left out)"}
PAGE = re.compile(r"^https://www\.bradford\.ac\.uk/scholarships/[^/?#]+/?$")
LEVEL = {"undergraduate": "bachelor", "postgraduate taught": "master", "postgraduate research": "phd", "foundation": "bachelor"}
GONE = re.compile(r"no longer available|no longer applicable|applying to a previous academic year", re.I)


def facts(body):
    """<dt>Label</dt><div data-field="..."><dd>value</dd></div>"""
    out = {}
    for dt in body.find_all("dt"):
        k = (clean(dt.get_text(" ", strip=True)) or "").lower()
        nxt = dt.find_next_sibling()
        dd = nxt if nxt is not None and nxt.name == "dd" else (nxt.find("dd") if nxt is not None else None)
        if k and dd is not None and k not in out:
            out[k] = clean(dd.get_text(" ", strip=True)) or ""
    return out


def sections(body):
    out = {}
    for h in body.find_all(["h2", "h3"]):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            items = sib.find_all("li")
            parts.append(" ".join(x.get_text(" ", strip=True) + ";" for x in items) if items else sib.get_text(" ", strip=True))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = facts(body)
    if not name or not f:
        return None, page_text, False
    sec = sections(body)
    overview = sec.get("overview") or ""
    elig = sec.get("eligibility") or sec.get("eligibility criteria")
    how = sec.get("how to apply") or f.get("how to apply")
    gone = bool(GONE.search(page_text))
    value_line = next((x for x in re.split(r"(?<=[.;])\s+", f"{sec.get('value') or ''} {overview}") if re.search(r"[£$€]\s?\d", x)), "")
    money = without_thresholds(value_line)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if money.strip() else (None, None, None, None)
    raw_deadline = f.get("apply by") or ""
    closes = parse_date(raw_deadline)
    who = f.get("available for") or ""
    words = " ".join(x for x in [overview, elig, how] if x)
    dom, intl = audience(words, "GB")
    if re.search(r"\binternational\b", name, re.I):
        dom, intl = False, True
    levels = sorted({v for k, v in LEVEL.items() if k in (f.get("study level") or "").lower()}) or sorted(set(levels_in(name)) - {"language", "vocational"})
    automatic = bool(re.search(r"automatically (be )?(considered|assessed|awarded)|no (separate )?application (is )?(required|needed)|"
                               r"you do not need to apply|no need to apply", words, re.I))
    category = category_of(name, default="") or category_of(f"{name} {value_line}")
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": value_line if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {overview[:300]}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig or ''}", "GB"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(value_line) if (lo or hi) else None,
        amount_note=(clean(value_line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Apply by"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=overview[:700] or None,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"facts": f, "available_for": who or None, "entry_year": f.get("entry year"),
                                   "how_to_apply": (how or "")[:1500] or None, "restricted_to": group_limit(name, elig or "")}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text, gone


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
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text, gone = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no facts)"]})
            continue
        if gone:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": ["no longer available (the page says so)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    kept = latest_years(records)
    write(SOURCE, META, kept, rejected)
    print(f"kept {len(kept)} ({len(records) - len(kept)} earlier entry years folded in), rejected {len(rejected)}, fetched {f.fetched}")


YEAR = re.compile(r"\s*[-–]\s*(20\d\d)[-/](\d\d)\s*$")


def latest_years(records):
    """one record per award: an award has a page per entry year ("... - 2025-26", "... - 2026-27"); the latest is kept and
    the others are listed in its details."""
    groups = {}
    for r in records:
        groups.setdefault(norm_for_match(YEAR.sub("", r["name"])), []).append(r)
    out = []
    for group in groups.values():
        group.sort(key=lambda r: (YEAR.search(r["name"]).group(1) if YEAR.search(r["name"]) else "", r["source_ref"]), reverse=True)
        top = group[0]
        if len(group) > 1:
            top["details"]["other_years"] = [{"name": r["name"], "url": r["url"]} for r in group[1:]]
        out.append(top)
    return out


if __name__ == "__main__":
    main()

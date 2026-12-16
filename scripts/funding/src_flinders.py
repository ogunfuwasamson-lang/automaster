"""Flinders University's scholarships (www.flinders.edu.au/scholarships/<award> and the international Vice-Chancellor's
scholarship pages under /international/apply/scholarships/): every page in the site's sitemap, read from its overview table
(opening and closing dates written day-month-year, value, duration, enrolment status, student type, level of study) and
its description, benefits, eligibility and application sections. A PhD project scholarship is one funded project, so one
that closed more than a year before the run is left out. robots.txt asks for 1 second between requests (60 seconds only
for one search engine) and has no rule for these pages.
Usage: python3 -I src_flinders.py [max_pages]
"""
import os
import re
import sys
from datetime import timedelta

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, norm_for_match, own_text, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "flinders"
BASE = "https://www.flinders.edu.au"
INSTITUTION = "Flinders University"
META = {"name": "Flinders University's scholarships", "url": f"{BASE}/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt asks for 1 s between requests and has no rule for these pages; every scholarship page in the sitemap "
                 "(project scholarships that closed more than a year before the run are left out)"}
PAGE = re.compile(r"^https://www\.flinders\.edu\.au/(scholarships/[^/?#]+|international/apply/scholarships/(?![^?#]*/vc-scholarship/[^/?#]+$)[^?#]+)$")
# "a permanent humanitarian visa" is one of the ways to be a domestic student, not a group an award is limited to
GROUP_AU = re.compile(r"\b(aboriginal|torres strait islander|indigenous|first nations|care leavers?|care[- ]experienced|refugees?|"
                      r"asylum seekers?|women(?!['’]s)|female|disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
INDIGENOUS = re.compile(r"\b(aboriginal|torres strait islander|indigenous australians?|first nations)\b", re.I)
OLD = (TODAY - timedelta(days=365)).isoformat()


def overview(main):
    """<div class="row display-flex"><div class="col-xs-4"><strong>Label</strong></div><div class="col-xs-8">value</div></div>"""
    out = {}
    for row in main.select("div.row.display-flex"):
        label, value = row.find("div", class_="col-xs-4", recursive=False), row.find("div", class_="col-xs-8", recursive=False)
        if label and value:
            k = (clean(label.get_text(" ", strip=True)) or "").lower()
            if k and k not in out:
                out[k] = clean(value.get_text(" ", strip=True)) or ""
    return out


def sections(main):
    """the text after each <h2> up to the next one, list items ending in semicolons."""
    out = {}
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        if title == "overview":
            continue
        parts = []
        for el in h.find_all_next():
            if el.name == "h2":
                break
            if el.name in ("p", "li") and not el.find(["p", "li"]):
                parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
            elif el.name == "li" and own_text(el):  # a list item introducing a sub-list ("one or more of the following:")
                parts.append(own_text(el))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def day_month_year(text):
    """'14-05-2025' -> 2025-05-14 (the site writes dates day-month-year with hyphens)."""
    return parse_date(re.sub(r"\b(\d{1,2})-(\d{1,2})-(20\d\d)\b", r"\1/\2/\3", text or ""))


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    f = overview(main)
    h1 = main.find("h1")
    name = f.get("title") or (clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None)
    if not name or not f:
        return None, page_text
    name = re.sub(r"\s+", " ", name)
    sec = sections(main)
    desc = sec.get("description")
    benefits = sec.get("benefits")
    elig = sec.get("eligibility")
    how = sec.get("application information") or sec.get("how to apply") or sec.get("apply now")
    value = f.get("scholarship value") or ""
    money = without_thresholds(value)
    line, lo, hi, cur = money_line(money, "AUD", dollar="AUD") if re.search(r"\$\s?\d", money) else (None, None, None, None)
    raw_close, raw_open = f.get("closing date") or "", f.get("opening date") or ""
    closes, opens = day_month_year(raw_close), day_month_year(raw_open)
    rolling = bool(re.search(r"ongoing|open all year|rolling", raw_close, re.I))
    student = f.get("student type") or ""
    intl = bool(re.search(r"international", student, re.I))
    dom = bool(re.search(r"domestic", student, re.I)) and not intl
    if not student:
        dom, intl = audience(" ".join(x for x in [elig, desc] if x), "AU")
    words = " ".join(x for x in [desc, benefits, elig, how] if x)
    limit = group_limit(name, elig or "", words=GROUP_AU)
    if limit and INDIGENOUS.search(limit) and not intl:
        dom = True  # Aboriginal and Torres Strait Islander awards are for Australian students
    level_text = (f.get("level of study") or "").lower()
    levels = sorted({lv for k, lv in [("higher degree", "phd"), ("research", "phd"), ("undergraduate", "bachelor"), ("coursework", "master"),
                                      ("postgraduate", "master"), ("honours", "bachelor")] if k in level_text})
    if "phd" in levels and "master" in levels and "coursework" not in level_text:
        levels.remove("master")
    levels = levels or sorted(set(levels_in(name)) - {"language", "vocational"})
    project = "phd" in levels and bool(re.search(r"\bproject\b|we are seeking|supervis", desc or "", re.I)) and len(levels) == 1
    category = "studentship" if project else category_of(name, default="") or category_of(f"{name} {value}")
    automatic = bool(re.search(r"automatically (be )?(considered|assessed|awarded)|no (separate )?application (is )?(required|needed)|"
                               r"you do not need to apply|no need to apply", words, re.I))
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(words) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    covers = (["tuition"] if re.search(r"tuition fee|fee offset|fee waiver", f"{value} {benefits or ''}", re.I) else []) + \
             (["stipend"] if re.search(r"stipend|living allowance", f"{value} {benefits or ''}", re.I) else [])
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_close if closes else None}.items() if v}
    ref = url.split("flinders.edu.au/", 1)[1]
    return record(
        SOURCE, ref, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {f.get('college') or ''} {(desc or '')[:300]}"))) or ["any"], domestic_only=dom,
        intl_eligible=intl, nationalities=nationalities_in(f"{name}. {elig or ''}", "AU"), category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, opens_on=opens, deadlines=[{"date": closes, "label": "Closing date"}] if closes else [],
        rolling=rolling, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=(desc or "")[:800] or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"overview": f, "benefits": benefits, "how_to_apply": (how or "")[:1500] or None,
                                   "duration": f.get("scholarship duration"), "enrolment_status": f.get("enrolment status"),
                                   "restricted_to": limit}.items() if v},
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
        ref = url.split("flinders.edu.au/", 1)[1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a scholarship page (no overview)"]})
            continue
        if r["category"] == "studentship" and r.get("deadline") and r["deadline"] < OLD:
            rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": [f"an old project scholarship (closed {r['deadline']})"]})
            continue
        bad = check(r, page_text)
        key = (norm_for_match(r["name"]), r.get("deadline"))
        if not bad and key in names:  # the same award on two addresses ("...project" and "...project1")
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(key)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

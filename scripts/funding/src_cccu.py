"""Canterbury Christ Church University's scholarships and bursaries (www.canterbury.ac.uk/study-here/fees-and-funding/scholarships-and-bursaries/<award>):
every award page in the site's sitemap. The pages are drawn by script, but the page's content (title, summary, study levels, and
the text in headings, paragraphs and lists) is in the JSON the server sends with it (window.REDUX_DATA, routing.entry), and that
is what is read. The listing page, blog posts and any other kind of page are left out, and so are the government schemes the
university only describes (NHS Learning Support Fund, Social Work bursary, DfE teacher-training bursaries: paid by the
government, not the university). robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_cccu.py [max_pages]
"""
import json
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "cccu"
BASE = "https://www.canterbury.ac.uk"
INSTITUTION = "Canterbury Christ Church University"
META = {"name": "Canterbury Christ Church University's scholarships and bursaries", "url": f"{BASE}/study-here/fees-and-funding/scholarships-and-bursaries",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap, read from the page's own data (government schemes only described by the university are left out)"}
PAGE = re.compile(r"^https://www\.canterbury\.ac\.uk/study-here/fees-and-funding/scholarships-and-bursaries/[^/?#]+/?$")
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "pgce": "master"}
GOVERNMENT = re.compile(r"awarded by the government|bursary from the government|available via the DfE|from the government|not administered (or administered )?by the University", re.I)
CLOSED = re.compile(r"\b(applications?|this fund|the fund|this scheme) (is|are) (now )?closed\b|\bnow closed\b", re.I)
DEADLINE = re.compile(r"\b(deadline|closing date|closes?|apply by|submitted by|no later than)\b", re.I)
HOME = re.compile(r"\bhome (fee[- ]paying )?(students?|fee status)|\bhome fee\b|fee[- ]assessed as (a )?home|home/EU", re.I)
GIVES = re.compile(r"what (do )?you (get|receive)|what will you (get|receive)|how much|value|award|funding|what is on offer", re.I)


def limit_of(name, text):
    """who the award is limited to, from its own words; the examples in brackets ("for example you are care experienced") are not a limit."""
    text = re.sub(r"\((?:for example|e\.g\.|such as|including|i\.e\.)[^)]*\)", " ", text or "")
    return group_limit(name, re.split(r"\b(?:priority|preference|prefer\w*|encouraged to apply|students who may)\b", text, maxsplit=1, flags=re.I)[0])  # what follows is a preference


def joined(parts):
    """items of a list as one text, each ended so that a sentence reader sees them apart."""
    return " ".join(x if re.search(r"[.;:!?]$", x) else x + ";" for x in parts)


def get_page(f, url):
    """one page, following a redirect only one hop and only within the same site."""
    try:
        return f.get(url, redirects=False)
    except HTTPError as e:
        if 300 <= e.status < 400 and e.location and urllib.parse.urlsplit(e.location).netloc == urllib.parse.urlsplit(url).netloc:
            return f.get(e.location, redirects=False)
        raise


def entry_of(html):
    """the page's own data: the JSON the server sends in window.REDUX_DATA (routing.entry)."""
    for sc in BeautifulSoup(html, "lxml").find_all("script"):
        t = sc.string or ""
        if "REDUX_DATA" in t[:100]:
            i = t.index("window.REDUX_DATA = ") + len("window.REDUX_DATA = ")
            text = re.sub(r"new Date\((\"[^\"]*\")\)", r"\1", re.sub(r"(?<=[:\[,])undefined(?=[,}\]])", "null", t[i:]))
            data, _ = json.JSONDecoder().raw_decode(text)
            return (data.get("routing") or {}).get("entry")
    return None


def inline(v):
    if isinstance(v, str):
        return v
    if isinstance(v, list):
        return "".join(inline(x) for x in v)
    if isinstance(v, dict):
        return inline(v.get("value"))
    return ""


def blocks(canvas):
    """[(kind, text)]: "h" for a heading, "p" for a paragraph or one item of a list."""
    out = []
    for b in canvas or []:
        t, v = b.get("type"), b.get("value")
        if t == "_table":
            continue
        items = v if (t == "_list" and isinstance(v, list)) else [v]
        for it in items:
            text = clean(re.sub(r"<[^>]+>", " ", inline(it)).replace("&nbsp;", " ").replace("&amp;", "&"))
            if text:
                out.append(("h" if t == "_heading" else "p", text))
    return out


def convert(url, html):
    e = entry_of(html)
    if not e:
        return None, "", "no page data"
    name = clean(e.get("title"))
    summary = clean(e.get("summary")) or ""
    kind = ((e.get("sys") or {}).get("contentTypeId")) or ""
    bl = blocks(e.get("canvas"))
    page_text = clean(" ".join([name or "", summary] + [t for _, t in bl])) or ""
    if kind != "scholarshipPage":
        return None, page_text, f"not an award page ({kind or 'unknown page type'})"
    if not name:
        return None, page_text, "no title"
    if GOVERNMENT.search(page_text):
        return None, page_text, "a government scheme the university only describes, not its own award"
    sections, head = {}, ""
    for k, t in bl:
        if k == "h":
            head = t
            sections.setdefault(head, [])
        else:
            sections.setdefault(head, []).append(t)
    body = clean(" ".join(t for _, t in bl)) or ""
    sentences = lambda txt: [x for x in re.split(r"(?<=[.!?])\s+", txt) if x]
    gives = " ".join(t for h, ts in sections.items() if GIVES.search(h) for t in ts)
    cands = [s for src in (gives, summary, body) for s in sentences(src) if re.search(r"£\s?\d", without_thresholds(s))
             and not re.search(r"\b(tuition )?fees?\b[^.]{0,40}\b(of|is|are|at)\s+£", s, re.I)]
    value_line = cands[0] if cands else ""
    line, lo, hi, cur = money_line(without_thresholds(value_line), "GBP") if value_line else (None, None, None, None)
    dl = next((s for s in sentences(body) if DEADLINE.search(s) and parse_date(s)), None)
    closes = parse_date(dl) if dl else None
    who = joined(t for h, ts in sections.items() if re.search(r"who is this for|who can apply|eligib", h, re.I) for t in ts)
    how = joined(t for h, ts in sections.items() if re.search(r"how do you apply|how to apply|apply", h, re.I) for t in ts)
    levels_raw = [clean(x.get("title")).lower() for x in e.get("scholarshipLevel") or []]
    levels = sorted({LEVEL[x] for x in levels_raw if x in LEVEL})
    if any("phd" in clean(x.get("title")).lower() for x in e.get("scholarshipAward") or []) or re.search(r"\bphd\b|doctoral", name, re.I):
        levels = sorted((set(levels) - {"master"} | {"phd"}) | ({"master"} if re.search(r"master", name, re.I) else set()))
    if not levels:
        levels = sorted(set(levels_in(f"{name} {summary}")) - {"language", "vocational"})
    words = " ".join(x for x in [summary, who, how] if x)
    dom, intl = audience(words, "GB")
    if "international" in levels_raw:
        dom, intl = (False, True)
    elif dom is None and HOME.search(words) and not intl:
        dom, intl = True, False
    automatic = bool(re.search(r"no (need|separate application|application)( (is )?(required|needed|necessary))?|automatically|you do not need to apply", how or body, re.I))
    category = category_of(name, default="") or category_of(f"{name} {value_line}")
    emails = sorted({x.rstrip(".") for x in EMAIL.findall(body) if EMAIL.fullmatch(x.rstrip("."))})[:3]
    status = "closed" if (not closes and CLOSED.search(body)) else None
    evidence = {k: v for k, v in {"name": name, "amount": value_line if (lo or hi) else None, "deadline": dl if closes else None}.items() if v}
    ref = url.rstrip("/").rsplit("/", 1)[-1]
    r = record(
        SOURCE, ref, name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {summary} {' '.join(clean(x.get('title')) for x in e.get('scholarshipStudy') or [])}"))) or ["any"],
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities_in(f"{name}. {who}", "GB"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value_line) if (lo or hi) else None,
        amount_note=(clean(value_line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        status=status, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=(summary or body)[:700] or None, eligibility=who or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"how_to_apply": how[:1500] or None, "restricted_to": limit_of(name, who),
                                   "award_types": [clean(x.get("title")) for x in e.get("scholarshipAward") or []] or None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )
    return r, page_text, None


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
    robots = f.get(f"{BASE}/robots.txt", cache=False)
    queue = [u for u in re.findall(r"(?im)^sitemap:\s*(\S+)", robots) if "news" not in u] or [f"{BASE}/sitemap.xml"]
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

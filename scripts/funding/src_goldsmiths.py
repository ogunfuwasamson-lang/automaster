"""Goldsmiths, University of London's scholarships, bursaries and fee waivers (www.gold.ac.uk/fees-funding/scholarships/<award>/):
every award page in the site's sitemap, read from its sections (value, number available, year of entry, eligibility
criteria, application deadlines, how to apply, selection process) and its introduction. Application forms, FAQs and
details pages under an award, and the schools' postgraduate funding pages (www.gold.ac.uk/pg/fees-funding/school-awards/,
lists of several programmes' awards, most of which have their own award pages), are left out. robots.txt has no rule for
these pages and sets no crawl-delay.
Usage: python3 -I src_goldsmiths.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup, NavigableString

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "goldsmiths"
BASE = "https://www.gold.ac.uk"
INSTITUTION = "Goldsmiths, University of London"
META = {"name": "Goldsmiths, University of London's scholarships, bursaries and fee waivers", "url": f"{BASE}/fees-funding/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap (not forms, FAQs or school lists)"}
PAGE = re.compile(r"^https://www\.gold\.ac\.uk/(fees-funding/scholarships|pg/fees-funding/school-awards)/[^?#]*$")
AWARD = re.compile(r"^https://www\.gold\.ac\.uk/fees-funding/scholarships/[^/]+/$")
DATE = r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)"
DEADLINE = re.compile(r"\b(?:deadline|closing date|closes?|close on|apply by|applications? (?:close|must be (?:received|submitted))|submit(?:ted)? by|"
                      r"no later than|by)\b[^.]{0,60}?" + DATE, re.I)


# "at least one award will be made to a home applicant with refugee experience": a share of the awards, not a limit on all
SHARE = re.compile(r"\b(at least one (award|scholarship|studentship|bursary)|one of the (awards|studentships|scholarships)|"
                   r"(some|a number of) (awards|places|scholarships) (are|will be) (reserved|ring-?fenced))\b", re.I)
COLOUR = re.compile(r"\b(students? of colou?r|people of colou?r|global (ethnic )?majority|racially minoriti[sz]ed|minority ethnic|ethnic minorit(y|ies)|bame)\b", re.I)


def who_for(name, intro, elig):
    """the words that limit an award to a group, or None (see common.group_limit)."""
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", elig or "") if not SHARE.search(x))
    found = group_limit(name, kept)
    if found:
        return found
    if COLOUR.search(name or ""):
        return f"{name} (who it's for, from its name)"
    for x in re.split(r"(?<=[.;!?])\s+", f"{intro} {kept}"):
        if COLOUR.search(x) and not SHARE.search(x) and not re.search(r"\b(prefer\w*|priority|encouraged)\b", x, re.I):
            return clean(x)[:300]
    return None


def countries_named(text):
    """nationalities_in, without reading a list item's "Be citizens of ..." as Belgium (BE)."""
    return nationalities_in(re.sub(r"\b([A-Z][a-z])(\s+(?:citizens?|nationals?)\b)", lambda m: m.group(1).lower() + m.group(2), text or ""), "GB")


def sections(blocks):
    """the article's div.content blocks in order: an introduction, then <h2>Heading</h2> followed by paragraphs, lists or bare
    text, up to the next <h2>."""
    out, links, title, buf = {}, [], "", []

    def flush():
        text = clean(" ".join(buf))
        if text:
            out[title] = f"{out[title]} {text}" if title in out else text

    for node in (n for content in blocks for n in content.children):
        if getattr(node, "name", None) == "h2":
            flush()
            title, buf = (clean(node.get_text(" ", strip=True)) or "").lower(), []
            continue
        if isinstance(node, NavigableString):
            buf.append(str(node))
            continue
        if not getattr(node, "name", None):
            continue
        for a in ([node] if node.name == "a" else node.find_all("a")):
            if a.get("href"):
                links.append((clean(a.get_text(" ", strip=True)) or "", a["href"].strip()))
        if node.name in ("ul", "ol"):
            buf.extend(li.get_text(" ", strip=True) + ";" for li in node.find_all("li"))
        else:
            buf.append(node.get_text(" ", strip=True))
    flush()
    return out, links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    h1 = s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    article = (s.select_one("main") or s).select_one("article") or s.select_one("main") or s
    blocks = [b for b in article.select("div.content") if not b.find_parent("div", class_="content")]
    page_text = clean(f"{name or ''} {' '.join(b.get_text(' ', strip=True) for b in blocks)}") or ""
    if not name or not blocks:
        return None, page_text
    sec, links = sections(blocks)
    intro = sec.get("", "")
    value = sec.get("value") or ""
    elig = sec.get("eligibility criteria") or sec.get("eligibility") or ""
    how = sec.get("how to apply") or ""
    when = sec.get("application deadlines") or sec.get("application deadline") or ""
    if not (value or elig or how):
        return None, page_text
    money = next((x for x in re.split(r"(?<=[.!?])\s+", value) if re.search(r"[£$€]\s?\d", x)), "") if value else \
        next((x for x in re.split(r"(?<=[.!?])\s+", intro) if re.search(r"[£$€]\s?\d", x)), "")
    line, lo, hi, cur = money_line(without_thresholds(money), "GBP", dollar="USD") if money else (None, None, None, None)
    m = DEADLINE.search(when) or DEADLINE.search(f"{how} {intro}")
    closes = parse_date(m.group(1)) if m else None
    if not closes and when:
        d = re.search(DATE, when)
        closes = parse_date(d.group(1)) if d else None
        m = d
    rolling = bool(re.search(r"rolling basis|on a rolling|any time|throughout the year", f"{when} {how}", re.I))
    words = " ".join(x for x in [intro, value, elig, how, when] if x)
    automatic = bool(re.search(r"no need to apply|automatically (be )?(considered|assessed|awarded|applied|eligible)|you do not need to apply|"
                               r"no (separate )?application (is )?(required|needed)|you don't need to apply", words, re.I))
    lead = f"{name} {intro} {elig[:400]}"
    levels = set()
    if re.search(r"\b(undergraduate|ug|bachelor'?s?|ba|bsc|bmus|foundation year|access programme)\b", f"{name} {intro[:400]}".replace("’", "'"), re.I):
        levels.add("bachelor")
    if re.search(r"\b(postgraduate taught|masters?|master'?s|ma|mfa|msc|mres|mmus|pgce|pgcert|pgdip|graduate diploma|postgraduate)\b",
                 f"{name} {intro[:400]}".replace("’", "'"), re.I):
        levels.add("master")
    if re.search(r"\b(ph\.?d|doctoral|doctorate|mphil|studentships?)\b", f"{name} {intro[:400]}", re.I):
        levels.add("phd")
    if not levels:
        levels = set(levels_in(lead)) - {"language", "vocational", "school"}
    dom, intl = audience(f"{intro} {value} {elig}", "GB")
    category = category_of(name, default="")
    if re.search(r"\bfee waiver\b", name, re.I):
        category = "fee_waiver"
    elif re.search(r"\bdiscount\b", name, re.I):
        category = "other" if re.search(r"accommodation", name, re.I) else "tuition_discount"
    elif re.search(r"studentship", name, re.I):
        category = "studentship"
    category = category or category_of(f"{name} {money}")
    covers = []
    if re.search(r"tuition|fee waiver|fees?\b", f"{name} {money}", re.I) and not re.search(r"accommodation", name, re.I):
        covers.append("tuition")
    if re.search(r"stipend|maintenance|living costs", money, re.I):
        covers.append("stipend")
    if re.search(r"accommodation", name, re.I):
        covers.append("housing")
    if re.search(r"\btravel\b", name, re.I):
        covers.append("travel")
    apply_link = None
    for text, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", text, re.I) and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    evidence = {k: v for k, v in {"name": name, "amount": money if (lo or hi) else None, "deadline": m.group(0) if closes and m else None}.items() if v}
    return record(
        SOURCE, url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=sorted(levels),
        fields=sorted(set(fields_in(f"{name} {intro[:400]}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=countries_named(f"{name}. {intro} {elig}"), category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money) if (lo or hi) else None,
        amount_note=(money or value)[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Application deadline"}] if closes else [],
        rolling=rolling and not closes, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=(intro or value)[:600] or None, eligibility=elig[:2000] or None, language="en",
        details={k: v for k, v in {"value": value[:1000] or None, "number_available": sec.get("number available"), "year_of_entry": sec.get("year of entry"),
                                   "application_deadlines": when[:500] or None, "how_to_apply": how[:1500] or None,
                                   "selection_process": (sec.get("selection process") or "")[:1000] or None,
                                   "restricted_to": who_for(name, intro, elig)}.items() if v},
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
        locs = [u.strip().replace("&amp;", "&") for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            urls |= {u for u in locs if PAGE.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} funding pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").split("gold.ac.uk/", 1)[-1]
        if not AWARD.match(url):
            why = "not an award page (a school's list of programme awards)" if "/school-awards/" in url else \
                "not an award page (the scholarships index)" if url.rstrip("/").endswith("/scholarships") else \
                "not an award page (an application form, FAQ or details page under an award)"
            rejected.append({"source_ref": ref, "name": None, "problems": [why]})
            continue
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no value, eligibility or how to apply)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:  # the same award on two pages: one is kept
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

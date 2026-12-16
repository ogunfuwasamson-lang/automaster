"""Aalto University's grants and awards (www.aalto.fi/en/grants-and-awards/<item>): every page under that path in the
site's sitemap. The pages are free text (a lead line and the call's own words: who can apply, the amount, the closing
date, how to apply); a page is read from that text. Kept: what a student or researcher can apply for (scholarships,
grants, fellowships, travel grants, calls of foundations that the pages pass on). Left out with a reason: pages that
only say they are in Finnish or Swedish (the English page holds no text), pages written in Finnish, and awards or news
that describe no application (a prize given to someone, an announcement of winners). robots.txt has no rule for these
pages and sets no crawl-delay.
Usage: python3 -I src_aalto.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "aalto"
BASE = "https://www.aalto.fi"
INSTITUTION = "Aalto University"
META = {"name": "Aalto University's grants and awards", "url": f"{BASE}/en/grants-and-awards",
        "publisher": INSTITUTION, "source_type": "university", "country": "FI",
        "terms": "robots.txt has no rule for these pages; every page under /en/grants-and-awards/ in the sitemap that describes something to apply for"}
PAGE = re.compile(r"^https://www\.aalto\.fi/en/grants-and-awards/[^/?#]+/?$")
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?"
DATE = re.compile(rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTH},?\s+20\d\d\b|\b{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+20\d\d\b|\b\d{{1,2}}\.\d{{1,2}}\.20\d\d\b|\b20\d\d-\d\d-\d\d\b", re.I)
DEADLINE_WORDS = re.compile(r"\b(deadline|closes?|closing|until|by|before|no later than|application (period|time)|applications? (is|are|must|can|should)|call (is )?open|open (from|until)|can be (applied|submitted)|submitted)\b", re.I)
APPLY = re.compile(r"\b(appl(y|ies|ied|ication|ications|icants?)|call for|calls? (is|are) open|submit\w*|aimed at|awards? (a )?(one )?(scholarship|grant)|grants? (are|is) (awarded|given|meant))\b", re.I)
FINNISH = re.compile(r"\b(ja|on|ei|että|ovat|tai|sekä|myös|apuraha\w*|stipendi\w*|hakea|haku\w*|rahasto\w*|säätiö\w*|saatio\w*|opiskelijoille|vuodelle|jaetaan)\b", re.I)
ENGLISH = re.compile(r"\b(the|and|of|for|to|is|are|will|with|from|by)\b", re.I)
VALUE = re.compile(r"\b(scholarships?|grants?|fellowships?|stipends?)\b", re.I)
PRIZE = re.compile(r"\b(prize|palkinto\w*|winners?|awarded to|honou?rs?)\b", re.I)


def deadline_in(text):
    """the closing date: the last full date of a sentence that names a deadline or an application period ('open 1-31 August 2023',
    '9.1. - 12.2.2026', 'by 18.5.2026'). Returns (date string as written, iso date) or (None, None)."""
    best = None
    for sentence in re.split(r"(?<=[a-z\)])\.\s+(?=[A-Z])|\n+", text or ""):
        if not DEADLINE_WORDS.search(sentence):
            continue
        for m in DATE.finditer(sentence):
            d = parse_date(m.group(0))
            if d and (best is None or d > best[1]):
                best = (m.group(0), d)
    return best or (None, None)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = body.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    ing = body.select_one(".aalto-article__ingress")
    lead = clean(ing.get_text(" ", strip=True)) if ing else None
    blocks = body.select(".aalto-user-generated-content")
    if not name or not (lead or blocks):
        return None, page_text
    paras = []
    for b in blocks:
        for el in b.find_all(["p", "li", "h2", "h3", "h4", "h5", "td"]):
            if el.find(["p", "li"]):
                continue
            t = clean(el.get_text(" ", strip=True))
            if t:
                paras.append(t)
    text = "\n".join(([lead] if lead else []) + [p for p in paras if p != lead])
    if re.search(r"This page is in (Finnish|Swedish)", page_text) or len(FINNISH.findall(text)) > len(ENGLISH.findall(text)):
        return {"reject": "the page is in Finnish or Swedish (no English text to read)"}, page_text
    if not (APPLY.search(text) or (VALUE.search(text) and re.search(r"\b(open to|value of the|amount is|worth|per (grant|scholarship)|awarding)\b", text, re.I))):
        return {"reject": "describes no application (an award given to someone, a news item or a foundation's description)"}, page_text
    if (PRIZE.search(f"{name} {lead or ''}") or re.search(r"\b(nominat\w+|jury)\b", text, re.I)) and not re.search(r"\b(apply|application|applicants?)\b", text, re.I):
        return {"reject": "a prize given without an application"}, page_text
    sentences = [x for line in text.split("\n") for x in re.split(r"(?<=[.!?])\s+(?=[A-Z$€£])", line) if x.strip()]
    parsed = {}  # the sentence as the money reader sees it (a crown written out is SEK, an income limit is dropped) -> the sentence as the page has it
    for x in sentences:
        n = without_thresholds(re.sub(r"(\d)\s*(?:Swedish )?(?:crowns?|kronor|kr\b)", r"\1 SEK", x))
        # a fund's total ("the total grant allocation will be 250,000 EUR") is not what one award is worth
        if re.search(r"[€$£]\s?\d|\d\s?(€|euros?|EUR|USD|dollars|SEK|GBP)|\bEuros?\s?\d", n, re.I) and not re.search(r"\btotal\b|\bbudget\b|\bpool\b", x, re.I):
            parsed.setdefault(n, x)
    money_lines = sorted(parsed, key=lambda x: not re.search(r"\b(each|per|range|between|typically|single|maximum|up to|worth|size|amount|value)\b", x, re.I))
    line, lo, hi, cur = money_line("\n".join(money_lines), "EUR", dollar="USD") if money_lines else (None, None, None, None)
    ev_amount = parsed.get(line) if (lo or hi) else None
    shown, closes = deadline_in(text)
    dom, intl = audience(text, "FI")
    if dom is None and intl is None and re.search(r"\bFinnish (nationality|citizen\w*|nationals?|residents?)\b|permanent residen\w+ (in|of) Finland|resident(s)? (in|of) Finland", text, re.I):
        dom, intl = True, False
    level_text = f"{name} {lead or ''} {text}"
    levels = sorted(set(levels_in(level_text)) - {"language", "vocational", "school"})
    category = category_of(name, default="") or category_of(f"{name} {lead or ''}", default="")
    if category in ("", "grant", "scholarship") and re.search(r"\btravel\b", f"{name} {lead or ''}", re.I):
        category = "travel_grant"
    elif category in ("", "grant") and re.search(r"\bresearch\b", f"{name} {lead or ''}", re.I):
        category = "research_grant"
    category = category or "scholarship"
    external = re.search(r"foundation|\bfund\b|rahasto|saatio|säätiö|embassy|fulbright|nokia|bank|society|bell labs|trust|\bAMI\b", f"{name} {lead or ''}", re.I)
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    links = [a["href"].strip() for b in blocks for a in b.find_all("a", href=True) if re.match(r"^https?://\S+$", a["href"].strip())]
    apply_url = next((l for l in links if not re.search(r"aalto\.fi/en/grants", l)), None) or url
    evidence = {k: v for k, v in {"name": name, "amount": ev_amount if (lo or hi) else None, "deadline": shown if closes else None}.items() if v}
    ref = url.rstrip("/").rsplit("/", 1)[-1]
    return record(
        SOURCE, ref, name=name, url=url, apply_url=apply_url, source_url=url, sponsor=None if external else INSTITUTION,
        provider_type="foundation" if external else "university", provider_country="FI", institution=None if external else INSTITUTION,
        host_countries=["FI"], levels=levels, fields=sorted(set(fields_in(f"{name} {lead or ''} {text}"))) or ["any"],
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities_in(f"{name}. {text}", "FI"), category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(line) if (lo or hi) else None,
        amount_note=(clean(line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="direct", requirements=requirements_in(text), description=(lead or text)[:700] or None,
        eligibility=None, contact_emails=emails, language="en",
        details={k: v for k, v in {"text": clean(" ".join(paras))[:3000] or None, "restricted_to": group_limit(name, " ".join(p for p in [lead, *paras] if p and not re.search(r"\d", p)))}.items() if v},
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
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            try:
                html = f.get(url, redirects=False)
            except HTTPError as e:  # one hop within the site, never to another
                if not (300 <= e.status < 400 and e.location and e.location.startswith(BASE + "/")):
                    raise
                url = e.location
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not a grant page (no text)"]})
            continue
        if "reject" in r:
            rejected.append({"source_ref": ref, "name": None, "problems": [r["reject"]]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

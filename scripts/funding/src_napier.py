"""Edinburgh Napier University's scholarships and bursaries (www.napier.ac.uk/study-with-us/bursaries/<award>): every award
page in the site's sitemap, read from its text: the amount, who may apply (many are for self-funding students living in a
named country or region, read as those countries), the level, the deadline and how to apply. The page listing external
funders is left out. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_napier.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (REGIONS, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "napier"
BASE = "https://www.napier.ac.uk"
INSTITUTION = "Edinburgh Napier University"
META = {"name": "Edinburgh Napier University's scholarships and bursaries", "url": f"{BASE}/study-with-us/bursaries",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.napier\.ac\.uk/study-with-us/bursaries/[^/?#]+$")
NOT_AWARD = {"external-opportunities"}
DATE = r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)"
DEADLINE = re.compile(r"\b(?:deadline|closing date|closes?|close on|apply by|applications? (?:close|must be (?:received|submitted))|submit(?:ted)? by|"
                      r"no later than)\b[^.]{0,80}?" + DATE, re.I)
OPENS = re.compile(r"\bopens?(?: on)?\b[^.]{0,30}?" + DATE, re.I)
WHERE = re.compile(r"\b(?:domiciled|living|resident|ordinarily resident)\b(?:\s+and\s+ordinarily\s+resident)?(?:\s+at the time of application)?\s+in\s+"
                   r"(?:any |one )?(?:of\s+)?(?:the following\s+(?:\w+\s+)?countries)?(?:\s+at the time of application)?\s*[:;|]?\s*", re.I)
EXCLUDING = re.compile(r"\b(?:excluding|except(?: for)?|apart from)\s+", re.I)
NORTH_AFRICA = {"DZ", "EG", "LY", "MA", "TN", "EH"}
AWARD_WORDS = re.compile(r"worth|award|scholarship|bursar|grant|discount|fund|contribution|provide|offer|receive|stipend|reduction|waiver", re.I)


def countries_after(text, start):
    """the countries listed from position start ("Benin, Cote d'Ivoire, Ghana and Togo at the time ..."), up to the first
    item that isn't one."""
    out = []
    for token in re.split(r"\s*(?:,|\||;|\bor\b|\band\b)\s*", text[start:start + 700]):
        token = token.strip(" .()")
        if not token:
            continue
        words = token.split()
        code = None
        for n in range(min(len(words), 5), 0, -1):  # "United Arab Emirates at the time of application" -> AE
            code = iso(" ".join(words[:n]))
            if code:
                break
        if not code:
            break
        out.append(code)
    return out


def countries_where(text):
    """the countries an award's students must live in, from "domiciled in ...", "living in any of the following countries: ..."
    and "Sub-Saharan Africa, excluding ..."; an empty list when the page names none."""
    found = set()
    for m in WHERE.finditer(text):
        rest = text[m.end():m.end() + 120]
        codes = countries_after(text, m.end())
        if not codes and re.match(r"(?:the\s+)?sub-saharan africa", rest, re.I):
            codes = sorted(set(REGIONS["africa"]) - NORTH_AFRICA)
        if not codes and re.match(r"(?:the\s+)?(?:EU|European Union)\b", rest):
            codes = list(REGIONS["eu"])
        found |= set(codes)
        x = EXCLUDING.search(text, m.end(), m.end() + 200)
        if x:
            found -= set(countries_after(text, x.end()))
    found.discard("GB")
    return sorted(found)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    h1 = s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    parts = s.select("div.introText, section.mainBodyText")
    links = [(clean(a.get_text(" ", strip=True)) or "", a["href"].strip()) for p in parts for a in p.find_all("a", href=True)]
    text = " | ".join(x for x in (clean(p.get_text(" | ", strip=True)) for p in parts) if x)
    plain = clean(" ".join(p.get_text(" ", strip=True) for p in parts)) or ""
    page_text = clean(f"{name or ''} {plain}") or ""
    if not name or len(plain) < 150:
        return None, page_text
    sentences = [x.strip(" |") for x in re.split(r"(?<=[.!?])\s+|\s\|\s", plain) if x.strip(" |")]
    money = next((x for x in sentences if re.search(r"[£$€]\s?\d", x) and AWARD_WORDS.search(x) and not re.search(r"household income|income (of|below|under)", x, re.I)), "")
    line, lo, hi, cur = money_line(without_thresholds(money), "GBP", dollar="USD") if money else (None, None, None, None)
    m = DEADLINE.search(plain)
    closes = parse_date(m.group(1)) if m else None
    o = OPENS.search(plain)
    opens = parse_date(o.group(1)) if o else None
    head = f"{name} {plain[:700]}".replace("’", "'")
    levels = set()
    if re.search(r"\b(undergraduate|bachelors?|bachelor's|ug)\b", head, re.I):
        levels.add("bachelor")
    if re.search(r"\b(postgraduate|masters?|master's|msc|mba|ma|pgde|pg)\b", head, re.I):
        levels.add("master")
    if re.search(r"\b(ph\.?d|doctoral|doctorate|research degree)\b", head, re.I):
        levels.add("phd")
    if not levels:
        levels = set(levels_in(head)) - {"language", "vocational", "school"}
    where = countries_where(text)
    nationalities = where or nationalities_in(re.sub(r"\b([A-Z][a-z])(\s+(?:citizens?|nationals?)\b)", lambda x: x.group(1).lower() + x.group(2), f"{name}. {plain}"), "GB")
    dom, intl = audience(plain, "GB")
    if nationalities:
        dom, intl = False, True
    elif dom is None and re.search(r"\b(eligible )?home (fee )?(status|students?)\b|ordinarily resident in (scotland|the uk)|scottish[- ]domiciled", plain, re.I) \
            and not re.search(r"\binternational\b|\boverseas\b", plain, re.I):
        dom, intl = True, False
    automatic = bool(re.search(r"no need to apply|automatically (be )?(considered|assessed|awarded|applied)|you do not need to apply|"
                               r"no (separate )?application (is )?(required|needed)|you don't need to apply", plain, re.I))
    category = category_of(name, default="")
    if re.search(r"\bdiscount\b", name, re.I):
        category = "tuition_discount"
    category = category or category_of(f"{name} {money}")
    covers = []
    if re.search(r"tuition", money, re.I):
        covers.append("tuition")
    if re.search(r"living|stipend|maintenance", money, re.I):
        covers.append("stipend")
    apply_link = None
    for t, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application form", t, re.I) and not href.lower().endswith((".doc", ".docx", ".pdf")):
            apply_link = href
            break
    elig = next((x for x in re.split(r"\s\|\s", text) if re.search(r"^eligib", x, re.I)), None)
    elig_text = plain[plain.lower().find("eligib"):][:2000] if "eligib" in plain.lower() else plain[:2000]
    evidence = {k: v for k, v in {"name": name, "amount": money if (lo or hi) else None, "deadline": m.group(0) if closes else None}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=sorted(levels),
        fields=sorted(set(fields_in(f"{name} {plain[:500]}"))) or ["any"], domestic_only=dom, intl_eligible=intl, nationalities=nationalities,
        category=category, covers=covers, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(money) if (lo or hi) else None, amount_note=money[:300] or None, deadline=closes,
        opens_on=opens if opens and (not closes or opens < closes) else None,
        deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], application_mode="automatic" if automatic else "direct",
        requirements=requirements_in(plain), description=plain[:600], eligibility=elig_text or elig, language="en",
        details={k: v for k, v in {"lives_in": where or None, "restricted_to": group_limit(name, elig_text)}.items() if v},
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
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rsplit("/", 1)[-1]
        if ref in NOT_AWARD:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (a list of external funders)"]})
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no award text)"]})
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

"""The University of Plymouth's scholarships, bursaries and support funds, and its funded PhD studentships
(www.plymouth.ac.uk/study/funding/scholarships/<award>, /study/funding/bursaries-and-support-funds/<fund>, its graduate
discount and NHS Learning Support Fund pages, and /study/research-degrees/postgraduate-research-studentships/<project>):
every such page in the site's sitemap. The pages are free text, so each record is read from the page's own words: what it
is worth, who it is for, the closing date and how to apply. Guides (US federal aid, policies), student stories and index
pages are not award pages and are not read. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_plymouth.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "plymouth"
BASE = "https://www.plymouth.ac.uk"
INSTITUTION = "University of Plymouth"
META = {"name": "The University of Plymouth's scholarships, bursaries, support funds and PhD studentships", "url": f"{BASE}/study/funding",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages and no crawl-delay; every award and studentship page in the sitemap"}
PAGE = re.compile(r"^https://www\.plymouth\.ac\.uk/study/(?:funding/(?:scholarships|bursaries-and-support-funds)/[^/?#]+|"
                  r"funding/(?:tuition-fee-discount-for-university-of-plymouth-graduates|nhs-learning-support-fund)|"
                  r"research-degrees/postgraduate-research-studentships/[^/?#]+)$")
AWARD = re.compile(r"scholarship|bursar|award|grant|fund|discount|studentship|fellowship|allowance|prize", re.I)
DEADLINE = re.compile(r"\b(?:deadline(?: for applications)?|closing date(?: for applications)?|applications? close|apply by|"
                      r"submitted by)\b[^.]{0,40}?((?:\d{1,2}(?:st|nd|rd|th)?\s+)(?:January|February|March|April|May|June|July|August|September|October|"
                      r"November|December)\s+20\d\d)", re.I)
VALUE = re.compile(r"[^.!?;]*?(?:worth|receive|award(?:ed)? of|bursary of|grant of|scholarship of|stipend|discount|off (?:tuition|your)|up to|"
                   r"per (?:year|annum|week|month)|a year|each year|annual)[^.!?;]*?[£$€]\s?\d[\d,]*(?:\.\d\d)?[^.!?;]*|"
                   r"[^.!?;]*?[£$€]\s?\d[\d,]*(?:\.\d\d)?[^.!?;]*?(?:worth|receive|bursary|grant|scholarship|stipend|discount|off|per (?:year|annum|week|month)|"
                   r"a year|each year|annual)[^.!?;]*", re.I)
ALTERNATIVES = re.compile(r"\b((one or more|at least one|any one|any|one) of (these|the following)( criteria| conditions| groups)?|"
                          r"from the following groups)\b", re.I)
NOT_LIMIT = re.compile(r"\b(regardless of|encourage\w*|equality|diversity|inclusi\w+|welcome applications|underrepresented|costs? incurred|"
                       r"as a result of|minimum required provision|those with dependents|if you have a disability)\b", re.I)
SANCTUARY = re.compile(r"\bsanctuary\b|\basylum\b|\brefugees?\b", re.I)
SKIP_TEXT = re.compile(r"^(Popular links|Contact us|Postcode:|Search)$")


def page_parts(s):
    """the text of the page's main content (div#main-content: the hero, the article body and the content modules) in page
    order, list items ending in semicolons, and the links in it."""
    main = s.select_one("#main-content") or s.body or s
    for t in main.select("nav, footer, form"):
        t.decompose()
    parts, links = [], []
    for el in main.find_all(["p", "li", "h1", "h2", "h3", "h4", "div", "td"]):
        if el.find(["p", "li", "div", "h1", "h2", "h3", "h4", "td", "ul", "ol", "table"]):
            continue
        t = el.get_text(" ", strip=True)
        if not t or SKIP_TEXT.match(t):
            continue
        if el.name in ("h1", "h2", "h3", "h4") and not t.endswith((":", "?", "!", ".")):
            t += ":"
        parts.append(t + (";" if el.name == "li" else ""))
    for a in main.find_all("a", href=True):
        links.append((clean(a.get_text(" ", strip=True)) or "", a["href"].strip()))
    text = clean(" ".join(parts))
    return ([text] if text else []), links


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "svg"]):
        t.decompose()
    body = s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    h1 = s.select_one("h1.hero-heading") or s.find("h1")
    heading = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    title = clean(re.sub(r"\s+-\s+University of Plymouth\s*$", "", s.title.get_text(" ", strip=True))) if s.title else None
    name = heading
    m = re.match(r"^(?:apply for|get|find)\b.*?\b(?:through|with|from) (?:the |our )?(.+?(?:Scholarship|Bursary|Award|Fund|Grant)s?)$", heading or "", re.I)
    if m:  # "Apply for mentoring and financial support through the Tamar Engineering Scholarship"
        name = m.group(1)
    elif title and (not heading or not AWARD.search(heading)) and AWARD.search(title) and len(title) < 120:
        name = title
    studentship = "/postgraduate-research-studentships/" in url
    texts, links = page_parts(s)
    text = clean(" ".join(texts)) or ""
    if not name or not text:
        return None, page_text
    evidence_name = name
    if studentship and re.search(r"\bpathway$", name, re.I):
        name = f"{name}: PhD studentships"  # a doctoral training partnership's pathway, with studentships to apply for
    meta = s.find("meta", attrs={"name": "description"})
    lead = clean(meta.get("content")) if meta and meta.get("content") else (texts[0][:400] if texts else None)
    value = ""
    for m in VALUE.finditer(without_thresholds(text)):
        v = clean(m.group(0)) or ""
        if re.search(r"\b(since \d{4}|has awarded|have awarded|in total|million|organisations|charities|minimum required provision|"
                     r"cost of|costs? (?:up to|of)|rent|you must have)\b", v, re.I):
            continue  # a total given out, or what a student must already have, is not what one award is worth
        value = v
        break
    value_quote = None
    if value:
        mm = re.search(r"[£$€]\s?\d[\d,]*(?:\.\d\d)?(?:\s*(?:-|–|to)\s*[£$€]?\s?\d[\d,]*(?:\.\d\d)?)?", value)
        value_quote = mm.group(0) if mm else None
    line, lo, hi, cur = money_line(value_quote, "GBP", dollar="USD") if value_quote else (None, None, None, None)
    m = DEADLINE.search(text)
    closes = parse_date(m.group(1)) if m else None
    deadline_quote = m.group(1) if m else None
    sentences = [x for x in re.split(r"(?<=[.;!?])\s+", text) if not NOT_LIMIT.search(x)]
    who = " ".join(sentences)
    dom, intl = audience(who, "GB")
    if re.search(r"\binternational (students?|applicants?) (paying|with) international (tuition )?fees|paying international tuition fees|"
                 r"international (fee|tuition fee)[- ]paying", text, re.I):
        dom, intl = False, True
    elif re.search(r"\bEU Hardship\b|\bEU students?\b", name):
        dom, intl = False, True
    codes = nationalities_in(f"{name}. {who}", "GB")
    if codes:
        dom, intl = False, True
    if studentship:
        levels = ["phd"]
    else:
        levels = sorted(set(levels_in(f"{name} {lead or ''}")) - {"language", "vocational", "school"})
        if re.search(r"\bundergraduate\b", name, re.I):
            levels = ["bachelor"]
        elif re.search(r"\bpostgraduate\b", name, re.I):
            levels = ["master"]
    automatic = bool(re.search(r"offered automatically|awarded automatically|applied automatically|automatically (be )?(identified|applied|awarded|considered|checked)|"
                               r"no separate application|a separate application will not be required|you do not need to apply|no need to apply", text, re.I))
    rolling = bool(re.search(r"\b(open all year|throughout the (academic )?year|at any time)\b", text, re.I)) and not closes
    if studentship:
        category = "studentship"
    else:
        category = category_of(name, default="") or category_of(f"{name} {value}")
        if re.search(r"\bdiscount\b", name, re.I):
            category = "tuition_discount"
        elif re.search(r"\b(hardship|emergency|support|assistance|what just happened)\b.*\bfund\b", name, re.I):
            category = "grant"
    covers = []
    if studentship and re.search(r"tuition fees", text, re.I):
        covers.append("tuition")
    if re.search(r"\bstipend\b", value, re.I):
        covers.append("stipend")
    limit = None
    if SANCTUARY.search(name):
        limit = f"{name} (for people seeking sanctuary, from its name)"
    else:
        limit = group_limit(name, "" if ALTERNATIVES.search(who) else who)
    apply_link = None
    for t, href in links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|online application|application form", t, re.I) \
                and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": evidence_name, "amount": value_quote if (lo or hi) else None,
                                  "deadline": deadline_quote if closes else None}.items() if v}
    statutory = bool(re.search(r"^NHS Learning Support Fund", name))
    return record(
        SOURCE, url.split("/study/", 1)[-1], name=name, url=url, apply_url=apply_link or url, source_url=url,
        sponsor="NHS Business Services Authority" if statutory else INSTITUTION, provider_type="government" if statutory else "university",
        provider_country="GB", institution=None if statutory else INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(name))) or ["any"], domestic_only=dom, intl_eligible=intl, nationalities=codes, category=category,
        covers=covers, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Closing date"}] if closes else [], rolling=rolling,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(text), description=lead,
        eligibility=text[:1500], contact_emails=emails, language="en",
        details={k: v for k, v in {"restricted_to": limit}.items() if v},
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
    print(f"sitemap: {len(urls)} award and studentship pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.split("/study/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no content)"]})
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

"""Sheffield Hallam University's scholarships, bursaries and discounts (www.shu.ac.uk/funding/scholarships-and-bursaries/<award>)
and its doctoral funding pages (www.shu.ac.uk/research/degrees/phd-scholarships/<page>): every such page in the site's
sitemap, read from its tags (home or international students, level), its overview, what you could receive, who can apply,
and when and how to apply. A doctoral page is kept only if it offers funding and its call is current: several are research
areas inviting self-funded applications or calls from 2016-2022, and those are left out. robots.txt has no rule for these
pages and sets no crawl-delay.
Usage: python3 -I src_shu.py [max_pages]
"""
import copy
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "shu"
BASE = "https://www.shu.ac.uk"
INSTITUTION = "Sheffield Hallam University"
META = {"name": "Sheffield Hallam University's scholarships, bursaries and doctoral funding", "url": f"{BASE}/funding/scholarships-and-bursaries",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every scholarship and doctoral funding page in the sitemap"}
PAGE = re.compile(r"^https://www\.shu\.ac\.uk/(funding/scholarships-and-bursaries|research/degrees/phd-scholarships)/[^/]+$")
DOCTORAL = re.compile(r"/research/degrees/phd-scholarships/")
LEVEL = {"undergraduate": ["bachelor"], "postgraduate": ["master"], "pgce": ["master"], "postgraduate research": ["phd"], "phd": ["phd"]}
DEADLINE = re.compile(r"\b(?:deadline|closing date|close[sd]? (?:on|at)?|apply by|by (?:12 noon |midday |noon |5pm |midnight )?on|"
                      r"applications? (?:close|must be (?:received|submitted)))\b[^.]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)
CALL_YEAR = re.compile(r"\b(?:interviews?|deadline|closing date|start(?:ing)?|commenc\w+|entry|intake|applications?|by)\b[^.]{0,60}?\b(20\d\d)\b", re.I)
FUNDED = re.compile(r"stipend|fully[- ]funded|funded (phd|doctoral|studentships?|scholarships?)|fees? (are |will be )?(paid|covered|waived)|"
                    r"(scholarships?|studentships?|awards?) (cover|provide|include|of £)|£\s?\d", re.I)
NOT_THE_AWARD = re.compile(r"deposit|cannot (go|be used)|household income|threshold|costs? of|fee of|charge|price|salary", re.I)


def award_money(text):
    """the first sentence that states the award's amount: a deposit, a cost or an income limit in another sentence is not it."""
    for sentence in re.split(r"(?<=[.;])\s+", without_thresholds(text or "")):
        if re.search(r"£\s?\d", sentence) and not NOT_THE_AWARD.search(sentence):
            return sentence
    return ""


def limit_of(name, text):
    """group_limit, without the sentences that only encourage or welcome a group to apply."""
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", text or "") if not re.search(r"\bencourag\w*|\bwelcomes?\b|\bwelcomed\b", x, re.I))
    return group_limit(name, kept)


def own_text(el):
    """an item's own words, without the items nested in it (they are read as items of their own)."""
    return clean(" ".join(str(t) for t in el.find_all(string=True) if t.find_parent(["li", "p"]) is el)) or ""


def column(s):
    """the page's main column, without the help box repeated in it for phones."""
    h1 = s.find("h1")
    col = h1.find_parent("div", class_=lambda c: c and "g__col-8@medium" in c) if h1 else None
    col = col or s.select_one("main") or s.body or s
    for box in col.find_all("div", class_=lambda c: c and "is--hidden@medium" in c):
        box.decompose()
    return col


def h2_sections(col):
    """the text under each <h2> in the column, up to the next one (tables and boxes included); list items end in semicolons."""
    c = copy.copy(col)
    titles = []
    for li in c.find_all("li"):
        li.append(";")
    for i, h in enumerate(c.find_all("h2")):
        titles.append((clean(h.get_text(" ", strip=True)) or "").lower())
        h.replace_with(f" @@H2-{i}@@ ")
    text = c.get_text(" ")
    out = {}
    for i, title in enumerate(titles):
        if not title or "added any courses" in title or title in out:
            continue
        m = re.search(rf"@@H2-{i}@@(.*?)(?:@@H2-\d+@@|$)", text, re.S)
        body = clean(re.sub(r"\s*;\s*", "; ", m.group(1))) if m else ""
        if body:
            out[title] = body
    return out


def domicile_codes(text):
    """the countries an award is limited to by where applicants live ("domiciled in Nigeria, Ghana, India ... or Vietnam")."""
    out = set()
    for m in re.finditer(r"\b(?:domiciled|domicile|ordinarily resident) in ((?:the )?[A-Z][^.;:]{2,400})", text or ""):
        for part in re.split(r",|\bor\b|\band\b", m.group(1)):
            part = re.sub(r"^the\s+", "", part.strip(), flags=re.I)
            if not part:
                continue
            c = iso(part)
            if not c:
                break  # the list has ended ("self-financing your tuition fees")
            out.add(c)
    out.discard("GB")
    return sorted(out)


def pick(sec, *keys):
    return next((v for k, v in sec.items() if any(k.startswith(x) for x in keys)), None)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    page_text = clean((s.body or s).get_text(" ", strip=True)) or ""
    h1 = s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text
    col = column(s)
    pills = [clean(a.get_text(" ", strip=True)) for a in col.select("a.pill")]
    sec = h2_sections(col)
    col_text = clean(" ".join(own_text(x) + (";" if x.name == "li" else "") for x in col.find_all(["p", "li"]) if own_text(x))) or ""
    lead = next((own_text(p) for p in col.find_all("p") if len(own_text(p)) > 40), "")
    overview = pick(sec, "overview") or lead
    receive = pick(sec, "what you could receive", "what you could get", "scholarship details") or ""
    elig = pick(sec, "who can apply", "eligibility")
    when = pick(sec, "when to apply", "how and when to apply")
    how = pick(sec, "how to apply") or when
    doctoral = bool(DOCTORAL.search(url))
    if doctoral:
        years = [int(y) for y in CALL_YEAR.findall(col_text)]
        if years and max(years) < TODAY.year - 1:
            return f"an old call (the page's dates are from {max(years)})", page_text
        if not FUNDED.search(col_text):
            return "not an award page (a research area inviting PhD applications, no funding offered)", page_text
    money = award_money(receive) or award_money(overview) or award_money(col_text)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if money else (None, None, None, None)
    if doctoral and hi is not None and hi < 1000:  # a fee or a small grant on the page, not the studentship
        line, lo, hi, cur, money = None, None, None, None, ""
    tags = [p.lower() for p in pills]
    if any("students" in t for t in tags):
        intl = "international students" in tags
        dom = "home students" in tags and not intl
    else:
        dom, intl = audience(" ".join(x for x in [overview, elig] if x), "GB")
    levels = sorted({x for t in tags for k, v in LEVEL.items() if t == k for x in v})
    if doctoral:
        levels = ["phd"]
    if not levels:
        levels = sorted(set(levels_in(f"{name} {overview or ''} {elig or ''}")) - {"language", "vocational"})
    if re.search(r"\bpostgraduate\b", name, re.I) and len(levels) > 1:  # "postgraduate discounts for recent graduates"
        levels = [x for x in levels if x != "bachelor"]
    display, quoted = name, name
    if doctoral and not re.search(r"scholarship|studentship|award|funding|fellowship|bursar|doctoral training|\bDTP\b", name, re.I):
        h2 = next((t for t in sec if re.search(r"call for applications|doctoral training partnership|funded phd", t, re.I)), None)
        heading = next((clean(h.get_text(" ", strip=True)) for h in col.find_all("h2") if h2 and (clean(h.get_text(" ", strip=True)) or "").lower() == h2), None)
        if heading:  # a research centre's page: the call it carries names the award
            quoted = heading
            call = re.sub(r"^call for applications for\s+", "", heading, flags=re.I)
            display = f"{call[0].upper()}{call[1:]} – {name}" if call != heading else heading
    m = DEADLINE.search(" ".join(x for x in [when, how, col_text] if x))
    closes = parse_date(m.group(1)) if m else None
    automatic = bool(re.search(r"no need to apply|automatically (be )?(considered|assessed|awarded|applied)|you do(n't| not) need to apply|"
                               r"no (separate )?application (is )?(required|needed)", f"{overview or ''} {how or ''}", re.I))
    category = category_of(display, default="") or category_of(f"{display} {money}")
    if re.search(r"travel (fund|grant|bursary|award)", name, re.I):
        category = "travel_grant"
    elif re.search(r"\bdiscount\b|\boffers? for alumni\b", f"{name} {money}", re.I) or \
            re.search(r"\b(\d{1,3}\s?%|half)[^.]{0,20}(fee waiver|discount|fee reduction)", receive[:200], re.I):
        category = "tuition_discount"
    elif doctoral and not re.search(r"scholarship|award|studentship", name, re.I):
        category = "studentship"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(col_text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    words = " ".join(x for x in [overview, receive, elig, how] if x)
    evidence = {k: v for k, v in {"name": quoted, "amount": money[:200] if (lo or hi) else None, "deadline": m.group(0) if m and closes else None}.items() if v}
    codes = sorted(set(nationalities_in(f"{name}. {elig or ''}", "GB")) | set(domicile_codes(elig or "")))
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=display, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {overview or ''}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=codes, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money) if (lo or hi) else None,
        amount_note=(receive or money)[:400] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=(overview or col_text)[:600] or None,
        eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"tags": pills or None, "how_to_apply": how, "when_to_apply": when,
                                   "restricted_to": limit_of(display, elig or overview or "")}.items() if v},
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
    print(f"sitemap: {len(urls)} funding pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.rsplit("/", 1)[-1]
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
        if isinstance(r, str):
            rejected.append({"source_ref": ref, "name": None, "problems": [r]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no title)"]})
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

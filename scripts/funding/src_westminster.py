"""The University of Westminster's scholarships (www.westminster.ac.uk/study/fees-and-funding/scholarships/<award>) and its
School of Life Sciences MPhil/PhD studentship projects (.../research-studentships/mphil-phd-studentships/<project> and
.../mphil-phd-fee-waiver-scholarships/<project>): every such page in the site's sitemap. A scholarship is read from its
introduction, its tags (fee status, level, mode, start, fee coverage) and its table (amount, eligibility, criteria, number
available, deadline). A studentship project is kept only while its call is current; the projects listed today were
advertised for 2019 and are left out as old calls. The contact and privacy pages are not awards. robots.txt has no rule
for these pages and sets no crawl-delay.
Usage: python3 -I src_westminster.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in,
                    money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "westminster"
BASE = "https://www.westminster.ac.uk"
INSTITUTION = "University of Westminster"
META = {"name": "The University of Westminster's scholarships and MPhil/PhD studentships", "url": f"{BASE}/study/fees-and-funding/scholarships",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every scholarship and studentship page in the sitemap"}
SCHOLARSHIP = re.compile(r"^https://www\.westminster\.ac\.uk/study/fees-and-funding/scholarships/(?!contact$|gdpr-statements$)[^/]+$")
STUDENTSHIP = re.compile(r"^https://www\.westminster\.ac\.uk/study/postgraduate/research-degrees/research-areas/[^/]+/research-studentships/"
                         r"mphil-phd-(studentships|fee-waiver-scholarships)[^/]*/[^/]+$")
PAGE = re.compile(f"{SCHOLARSHIP.pattern}|{STUDENTSHIP.pattern}")
LEVEL = {"undergraduate": "bachelor", "postgraduate": "master", "research": "phd", "phd": "phd"}
DEADLINE = re.compile(r"\b(?:deadline|closing date|close[sd]? on|apply by|applications? (?:close|must be (?:received|submitted)))\b[^.]{0,60}?"
                      r"(\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d\d)", re.I)
CALL_YEAR = re.compile(r"\b(?:interviews?|deadline|closing date|start(?:ing)?|commenc\w+|entry|intake|applications?)\b[^.]{0,60}?\b(20\d\d)\b", re.I)


NOT_THE_AWARD = re.compile(r"deposit|cannot (go|be used)|household income|threshold|costs? of|fee of|charge|price", re.I)


def award_money(text):
    """the first sentence that states the award's amount: a deposit, a cost or an income limit in another sentence is not it."""
    for sentence in re.split(r"(?<=[.;])\s+", without_thresholds(text or "")):
        if re.search(r"[£$€]\s?\d", sentence) and not NOT_THE_AWARD.search(sentence):
            return sentence
    return ""


def limit_of(name, text):
    """group_limit, without the sentences that only encourage or welcome a group to apply."""
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", text or "") if not re.search(r"\bencourag\w*|\bwelcomes?\b|\bwelcomed\b", x, re.I))
    return group_limit(name, kept)


def own_text(el):
    """an item's own words, without the items nested in it (they are read as items of their own)."""
    return clean(" ".join(str(t) for t in el.find_all(string=True) if t.find_parent(["li", "p", "td"]) is el)) or ""


def cell_text(td):
    """a table cell's text, list items ending in semicolons so a quote stops at the end of its item."""
    parts = [own_text(x) + (";" if x.name == "li" else "") for x in td.find_all(["p", "li"]) if own_text(x)]
    loose = own_text(td)
    return clean(" ".join(([loose] if loose else []) + parts)) or ""


def h2_sections(main):
    """the text under each <h2>, up to the next one."""
    out = {}
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_all_next():
            if sib.name == "h2":
                break
            if sib.name in ("p", "li") and own_text(sib):
                parts.append(own_text(sib) + (";" if sib.name == "li" else ""))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def scholarship(url, s, main, name, page_text):
    rows = {}
    for tr in main.select("table tr"):
        th, td = tr.find("th"), tr.find("td")
        if th and td:
            rows[(clean(th.get_text(" ", strip=True)) or "").lower()] = cell_text(td)
    if not rows:
        return None
    intro_el = main.select_one("div.field--name-field-introduction")
    intro = clean(intro_el.get_text(" ", strip=True)) if intro_el else ""
    tags = [clean(t.get_text(" ", strip=True)) for t in main.select("div.tag-group span.tag")]
    amount = rows.get("amount") or ""
    money = award_money(amount)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if money else (None, None, None, None)
    elig = " ".join(x for x in [rows.get("eligibility"), rows.get("criteria")] if x) or None
    raw_deadline = rows.get("deadline") or ""
    later = re.search(r"\bDeadline:\s*(.{0,60})", raw_deadline[10:]) if len(raw_deadline) > 10 else None  # "7 June 2026 ... Deadline: Monday 7 June 2027"
    closes = parse_date(later.group(1)) if later and parse_date(later.group(1)) else parse_date(raw_deadline)
    deadline_quote = None
    if closes:
        m = re.search(r"\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+20\d\d", later.group(1) if later and parse_date(later.group(1)) else raw_deadline)
        deadline_quote = m.group(0) if m else None
    shut = bool(re.search(r"applications? (are|is) (currently |now )?closed", raw_deadline, re.I))
    opens_text = re.search(r"will open in ([A-Z][a-z]+ 20\d\d)", raw_deadline)
    fee = [t for t in tags if re.match(r"^(UK|Home|International|EU|Overseas)$", t, re.I)]
    if fee:
        intl = any(re.match(r"^(International|EU|Overseas)$", t, re.I) for t in fee)
        dom = any(re.match(r"^(UK|Home)$", t, re.I) for t in fee) and not intl
    else:
        dom, intl = audience(f"{intro} {elig or ''}", "GB")
    levels = sorted({LEVEL[t.lower()] for t in tags if t.lower() in LEVEL}) or sorted(set(levels_in(f"{name} {intro}")) - {"language", "vocational"})
    category = category_of(name, default="") or category_of(f"{name} {amount}")
    if re.search(r"fee waiver", amount, re.I) and not (lo or hi):
        category = "fee_waiver"
    covers = []
    if re.search(r"tuition fee|fee waiver|full fee", amount, re.I):
        covers.append("tuition")
    if re.search(r"maintenance|living|stipend|/month|per month", amount, re.I):
        covers.append("stipend")
    automatic = bool(re.search(r"no need to apply|automatically (considered|assessed|awarded)|you do not need to apply|no application (is )?(required|needed)",
                               f"{intro} {elig or ''} {raw_deadline}", re.I))
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(" ".join(rows.values())) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": money[:200] if (lo or hi) else None, "deadline": deadline_quote}.items() if v}
    return record(
        SOURCE, url.rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels, fields=sorted(set(fields_in(f"{name} {intro}"))) or ["any"],
        domestic_only=dom, intl_eligible=intl, nationalities=nationalities_in(f"{name}. {elig or ''}", "GB"), category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(amount) if (lo or hi) else None,
        amount_note=amount[:400] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(elig or ""),
        description=intro or None, eligibility=elig, contact_emails=emails, language="en",
        details={k: v for k, v in {"tags": tags or None, "number_available": rows.get("number available"), "deadline_text": raw_deadline[:300] or None,
                                   "opens": opens_text.group(1) if opens_text else None,
                                   "restricted_to": limit_of(name, f"{intro} {elig or ''}")}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )


def studentship(url, s, main, name, page_text):
    """a funded MPhil/PhD project: kept only while its call is current."""
    sec = h2_sections(main)
    apply_text = " ".join(v for k, v in sec.items() if "apply" in k)
    years = [int(y) for y in CALL_YEAR.findall(f"{apply_text} {page_text}")]
    if years and max(years) < TODAY.year - 1:
        return f"an old studentship call (the page's dates are from {max(years)})"
    background = sec.get("background to research and synopsis") or ""
    entry = sec.get("entry requirements")
    m = DEADLINE.search(f"{apply_text} {page_text}")
    closes = parse_date(m.group(1)) if m else None
    fee_waiver = "fee-waiver" in url
    return record(
        SOURCE, url.split("/research-studentships/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=["phd"],
        fields=sorted(set(fields_in(f"{name} {background[:400]}"))) or ["any"], domestic_only=None, intl_eligible=None,
        category="fee_waiver" if fee_waiver else "studentship", covers=["tuition"] if fee_waiver else [],
        deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [], application_mode="direct",
        requirements=requirements_in(entry or ""), description=background[:600] or None, eligibility=entry, language="en",
        details={"how_to_apply": apply_text[:600] or None}, evidence={k: v for k, v in {"name": name, "deadline": m.group(0) if m and closes else None}.items() if v},
        review_state="auto_verified",
    )


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean((s.body or s).get_text(" ", strip=True)) or ""  # the title sits above <main>
    h1 = s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text
    if STUDENTSHIP.match(url):
        return studentship(url, s, main, name, page_text), page_text
    return scholarship(url, s, main, name, page_text), page_text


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
    print(f"sitemap: {len(urls)} scholarship and studentship pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = url.split("/research-studentships/", 1)[-1] if STUDENTSHIP.match(url) else url.rsplit("/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no award table)"]})
            continue
        bad = check(r, page_text)
        if not bad and r.get("deadline") and r["deadline"] < f"{TODAY.year - 2}-12-31":
            bad = [f"an old call (deadline {r['deadline']})"]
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

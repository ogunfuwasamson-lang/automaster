"""The University of Southampton's scholarships (www.southampton.ac.uk/study/fees-funding/scholarships): every award
page its sitemap lists. Each page has the same parts: a "Key information" list (funding type, total value, application
deadline, a line on who it's for), what you get, who is eligible, the eligible countries, and how to apply (many are
awarded automatically to eligible offer-holders who pay a deposit). Pages about outside schemes (Chevening, Commonwealth,
Fulbright, GREAT and other partners) are left to those sources. robots.txt disallows nothing on these pages.
Usage: python3 -I src_southampton.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, html_text, iso, levels_in,
                    money_line, parse_date, record, write)

SOURCE = "southampton"
BASE = "https://www.southampton.ac.uk"
SITEMAPS = [f"{BASE}/sitemap1.xml", f"{BASE}/sitemap2.xml"]
META = {"name": "The University of Southampton's scholarships", "url": f"{BASE}/study/fees-funding/scholarships",
        "publisher": "University of Southampton", "source_type": "university", "country": "GB",
        "terms": "robots.txt disallows nothing on these pages; award pages listed in the site's sitemaps"}
PAGES = re.compile(r"^https://www\.southampton\.ac\.uk/study/fees-funding/(?:scholarships|postgraduate/scholarships|undergraduate)/[a-z0-9-]+$")
SKIP = re.compile(r"/(?:partnerships-[a-z-]+|great-[a-z-]+|scholarships-great-[a-z-]+|search|eligibility|terms-conditions|external-funding|scholarships)$")
COVERS = {"tuition": r"tuition", "stipend": r"stipend|living costs|maintenance|living allowance", "travel": r"flights?|airfare|travel",
          "visa": r"\bvisa\b", "housing": r"accommodation", "insurance": r"insurance"}
HOME = {"GB", "GG", "IM", "JE"}  # UK fee status: the UK, the Channel Islands and the Isle of Man
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
DATE = rf"\d{{1,2}} (?:{MONTHS}) 20\d\d"
ALL_COUNTRIES = 150  # a list this long is "every country" (less any it leaves out), not a short list
SPECIAL = re.compile(r"\b(heritage|ethnic\w*|refugees?|asylum|sanctuary|care[- ]experienced|care leavers?|estranged|young carers?)\b", re.I)


def cut(s, n):
    s = clean(s) if s else None
    return s[:n] if s else None


def sections(main):
    """h2/h3 heading -> its text (lines joined with newlines), in page order."""
    out = {}
    for h in main.select("h2, h3"):
        name = clean(h.get_text(" ", strip=True))
        lines = []
        for sib in h.next_elements:
            if sib is h:
                continue
            if getattr(sib, "name", None) in ("h2", "h3"):
                break
            if isinstance(sib, str) and sib.strip() and not any(getattr(p, "name", None) in ("script", "style") for p in sib.parents):
                lines.append(sib.strip())
        out.setdefault(name, "\n".join(lines))
    return out


def ddmmyyyy(s):
    m = re.search(r"\b(\d{1,2})/(\d{1,2})/(20\d\d)\b", s or "")
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else None


def parse(url, html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body
    h1 = main.select_one("h1")
    name = clean(h1.get_text(" ", strip=True)) if h1 else None
    facts = {clean(dt.get_text(" ", strip=True)): clean(dt.find_next_sibling("dd").get_text(" ", strip=True))
             for dt in main.select("dt") if dt.find_next_sibling("dd")}
    if not name:
        return None
    text = main.get_text("\n", strip=True)
    sec = sections(main)
    get = lambda *keys: next((sec[k] for k in keys if sec.get(k)), "")
    old_layout = "Total value" not in facts and "Funding type" not in facts
    if old_layout:
        if not sec.get("Eligibility"):
            return None
        first_h2 = main.select_one("h2:not(:-soup-contains('Breadcrumb'))")
        intro_lines = []
        for el in h1.next_elements:
            if el is first_h2:
                break
            if isinstance(el, str) and el.strip() and el.strip() not in (name, "More", "Undergraduate scholarships", "Postgraduate scholarships"):
                intro_lines.append(el.strip())
        intro = "\n".join(intro_lines)
        # the value: a sentence naming one amount, or the amounts a student "will receive" (not income limits)
        sentences = [x for l in intro_lines for x in re.split(r"(?<=\.)\s+", l)]
        paid = [x for x in sentences if re.search(r"(?:receive|worth|scholarships? of|awards? of)\s+£\s?[\d,]+", x)]
        single = [x for x in sentences if len(re.findall(r"£\s?[\d,]+", x)) == 1]
        facts["Total value"] = " ".join(paid) if paid else (single[0] if single else "")
        closing = [m for m in re.finditer(DATE, get("Deadline to apply", "Deadline", "Key dates", "How to apply"))
                   if re.search(r"until|deadline|by|clos", get("Deadline to apply", "Deadline", "Key dates", "How to apply")[max(0, m.start() - 60):m.start()], re.I)]
        if closing:
            last = max(closing, key=lambda m: parse_date(m.group(0)) or "")
            facts["Application deadline"] = last.group(0)
        facts["Eligibility"] = ""
        sec.setdefault("Overview", intro)
    gets = get("What you get")
    elig = get("Eligibility")
    how = get("How to apply")
    countries_block = re.search(r"\nShow eligible countries\n(.+?)(?=\n(?:Permanent residency|How to apply|Fee status|Check your fee status|Eligibility)\n|\Z)", text, re.S)
    countries = []
    for line in (countries_block.group(1).split("\n") if countries_block else []):
        code = iso(line.strip())
        if code and code not in countries:
            countries.append(code)
    funding = facts.get("Funding type") or ""
    value = facts.get("Total value") or ""
    line, lo, hi, cur = money_line(value, "GBP", dollar=None) if value else (None, None, None, None)
    got = [float(x.replace(",", "")) for x in re.findall(r"(?:receive|worth|scholarships? of|awards? of)\s+£\s?([\d,]+)", value)]
    if old_layout and len(got) > 1:  # "you will receive £2,000 ... you will receive £1,000"
        lo, hi, cur = min(got), max(got), "GBP"
    deadline = ddmmyyyy(facts.get("Application deadline")) or parse_date(facts.get("Application deadline") or "")
    rolling = bool(re.fullmatch(r"No deadline", facts.get("Application deadline") or "", re.I))
    who = facts.get("Eligibility") or ""
    everything = f"{name}\n{who}\n{elig}"
    held = r"(?:first[- ]class|2:1|upper second[- ]class|good|an?|your)\s+(?:honours\s+)?(?:undergraduate|bachelor'?s)\s+degree"  # a requirement, not the level
    lv = lambda s: sorted(set(levels_in(re.sub(held, "", re.sub(r"\b(?:BSc|BA|BEng|LLB)\b", "bachelor's", re.sub(r"\b(?:MA|MSc|LLM|MBA|MRes)\b", "master's", s or "")), flags=re.I)))
                          & {"bachelor", "master", "phd"})
    levels = lv(name) or lv(who) or lv(elig)
    domestic, intl = audience(f"{who}\n{elig}", "GB")
    if countries and set(countries) <= HOME:
        domestic, intl = True, False
    elif countries:
        domestic, intl = False, True
    automatic = bool(re.search(r"do not need to apply separately|Awarded automatically|we will email you", text))
    special = SPECIAL.search(f"{who} {elig}")
    category = ("tuition_discount" if re.search(r"reduction|discount", funding, re.I) else "fee_waiver" if re.search(r"waiver", funding, re.I)
                else "bursary" if re.search(r"bursary", f"{funding} {name}", re.I) else category_of(name))
    covers = sorted(k for k, rx in COVERS.items() if re.search(rx, f"{funding}\n{gets}", re.I))
    emails = sorted({e for e in EMAIL.findall(get("Help and advice")) if not re.match(r"^[a-z]+\.[a-z]+@", e)})  # team mailboxes, not people's
    status = None
    if deadline and deadline < TODAY.isoformat():
        status = "closed"
    return record(
        SOURCE, "/" + url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url,
        sponsor="University of Southampton", provider_type="university", institution="University of Southampton", provider_country="GB",
        host_countries=["GB"], levels=levels, fields=fields_in(everything) or ["any"], nationalities=[c for c in countries if c not in HOME] if not domestic else [],
        domestic_only=domestic, intl_eligible=intl, category=category, application_mode="automatic" if automatic else "direct",
        covers=covers, full_funding=True if {"tuition", "stipend"} <= set(covers) else None,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None,
        deadline=deadline, rolling=rolling, status=status, eligibility=cut(elig or who, 2000), description=cut(get("Overview") or who, 800),
        contact_emails=emails, language="en",
        details={k: v for k, v in {"funding_type": funding or None, "who_for": who or None, "what_you_get": cut(gets, 600),
                                   "how_to_apply": cut(how, 600), "deadline_note": cut(get("Deadline"), 200),
                                   "nationality_rule": cut(get("Permanent residency"), 300),
                                   "restricted_to": cut(who, 300) if special else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": value if (lo or hi) else None,
                                    "deadline": facts.get("Application deadline") if deadline else None}.items() if v},
        **({"_layout": "old"} if old_layout else {}),
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    urls = []
    for sm in SITEMAPS:
        for u in re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", f.get(sm)):
            if PAGES.match(u) and not SKIP.search(u) and u not in urls:
                urls.append(u)
    records, rejected, kept = [], [], []
    for u in sorted(urls):
        try:
            html = f.get(u)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": u, "name": None, "problems": [str(e)]})
            continue
        r = parse(u, html)
        if not r:
            continue
        r.pop("_layout", None)
        bad = check(r, html_text(html) or "")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    # an award open to every country lists about 200 of them: keep it as open to all, less the ones its list leaves out
    # (a "global" award skips the countries that have their own); "all" is what the full lists on the site add up to
    everyone = set().union(*[set(r["nationalities"]) for r in records if len(r["nationalities"]) >= ALL_COUNTRIES] or [set()])
    for r in records:
        if len(r["nationalities"]) >= ALL_COUNTRIES:
            r["nationalities_excluded"] = sorted(everyone - set(r["nationalities"]) - HOME)
            r["nationalities"] = []
            r["details"]["countries"] = "every country on the site's list" + (" except those with their own award" if r["nationalities_excluded"] else "")
    write(SOURCE, META, records, rejected)
    print(f"pages {len(urls)}, kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Memorial University of Newfoundland's scholarship pages (www.mun.ca/scholarships/...): every page its site map lists.
Faculty, school and campus pages list their awards as a heading and its terms (who it's for, how it's chosen, its
value, whether an application is needed); single-award pages (Schulich Leader, SHAD, Harrison McCain and the like)
are one award each; the international entrance page lists the scholarships international students are automatically
considered for. robots.txt disallows only the upcoming calendar and staging pages; Memorial has no sitemap.xml.
Usage: python3 -I src_memorial.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, norm_for_match,
                    parse_date, record, requirements_in, slugify, write)

SOURCE = "memorial"
BASE = "https://www.mun.ca"
INSTITUTION = "Memorial University of Newfoundland"
META = {"name": "Memorial University of Newfoundland's scholarships, bursaries and awards", "url": f"{BASE}/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt disallows only the upcoming calendar and staging; every page the scholarships site map lists"}
AWARD_WORDS = re.compile(r"\b(scholarships?|bursar(?:y|ies)|awards?|prizes?|fellowships?|medals?|grants?)\b", re.I)
# section labels on award pages, not awards ("Deadline" on the SHAD page, "International students" as a heading)
NOT_AWARD = re.compile(r"^(contact|phone|email|fax|office|address|hours|location|undergraduate|graduate|eligibility|how to apply|notes?|deadlines?|"
                       r"value|criteria|selection|renewal|application|apply|important dates|faqs?|(?:international|domestic|canadian|"
                       r"newfoundland and labrador) students?)\b", re.I)
PLACE = r"(?:[A-Z][\w'’.-]*(?:\s+(?:and|of|de|la|du)?\s*[A-Z][\w'’.-]*){0,4})"
# who an award is for, when the terms say so as a requirement: a place (a Newfoundland and Labrador region, a town, a
# high school), a group, a team, or the families of a company's or a union's members
RESTRICT = re.compile(
    r"(?:self-identif\w+ as|who identif(?:y|ies) as)[^.;]{0,120}|"
    r"\b(?:Indigenous|First Nations|Aboriginal|M[ée]tis|Inuit|Innu|Mi'kmaq|Black|African[- ]Canadian|racialized|female|women)\s+"
    r"(?:students?|applicants?|graduate students?|candidates?)\b[^.;]{0,100}|"
    rf"\b(?i:residents?|natives?|graduates?|graduating students?|students?|applicants?|candidates?) (?:of|from|who (?:reside|resides|live|lives) in) "
    rf"(?:the )?(?:Province of |City of |Town of |Community of )?(?!Memorial\b|MUN\b|University\b|the University\b|Faculty\b|School\b|"
    rf"Department\b|Bachelor\b|Master\b|Doctor\b|Diploma\b|Marine Institute\b|Grenfell\b){PLACE}"
    rf"(?: Region| area| District| Peninsula| Coast| High School| Academy| Collegiate)?[^.;]{{0,80}}|"
    r"\bgraduated from a high school in (?:the )?(?:Province of )?Newfoundland(?: and Labrador)?[^.;]{0,60}|"
    r"\b(?i:high|secondary) (?i:schools?) in (?:the )?(?:Province of )?(?:Newfoundland(?: and Labrador)?|Labrador|Atlantic Canada)\b[^.;]{0,40}|"
    r"\b(?:sons?|daughters?|children|dependants?|dependents?|spouses?|grandchildren|family members?) of (?:a |an )?(?:current |former |deceased )?"
    r"(?:employees?|members?|staff|veterans?|retirees?|firefighters?|police officers?)[^.;]{0,100}|"
    r"\bmembers? of (?:the |a )?(?:Memorial |Sea-Hawks |Seahawks |varsity )?[\w ]{0,30}team\b[^.;]{0,80}")
BIOGRAPHY = re.compile(r"\b(was|were|had been|born|died|passed away|served|worked|retired|graduated in|established by|in memory of)\b", re.I)
VALUE = re.compile(r"\b(?:valued at|value of|in the amount of|(?:prize|award|scholarship|bursary|fellowship|grant)s? of)\s+(?:up to\s+|a total of\s+)?"
                   r"(\$\s?\d[\d,]*(?:\.\d\d)?)", re.I)


def required(text, m):
    """a match that sets a rule: not a preference, not the donor's story."""
    a = text.rfind(". ", 0, m.start())
    b = text.find(". ", m.end())
    sentence = text[a + 1 if a >= 0 else 0:b if b >= 0 else len(text)]
    before = text[max(0, a - 300) if a >= 0 else 0:m.start()]
    return not BIOGRAPHY.search(sentence) and not re.search(r"prefer|priority|first consideration", sentence + " " + before[-120:], re.I)


def entries(box, page_url):
    """(name, terms, address) for each award heading in a content block: an <h5> and what follows it up to the next
    heading; the address is the award's own anchor (#d.en.N) where the heading links to one or the block has one."""
    out = []
    anchor = box.find_previous_sibling("span", id=re.compile(r"^d\.en\.\d+$"))
    for h in box.find_all("h5"):
        a = h.find("a", href=re.compile(r"#d\.en\.\d+$"))
        name = clean(re.sub(r"\s+", " ", h.get_text(" ", strip=True)))
        bits = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3", "h4", "h5", "h6"):
                break
            bits.append(sib.get_text(" ", strip=True))
        terms = clean(" ".join(bits)) or ""
        # an award names itself as one ("... Scholarship", "... Bursary"), or as the body that gives it ("Loran Scholars Foundation")
        if name and not NOT_AWARD.match(name) and len(terms) >= 60 and (AWARD_WORDS.search(name) or re.search(r"\b(Foundation|Trust|Fund|Program)\b", name)):
            where = (BASE + a["href"] if a["href"].startswith("/") else a["href"]) if a else \
                (f"{page_url}#{anchor['id']}" if anchor and len(box.find_all("h5")) == 1 else page_url)
            out.append((name, terms, where))
    return out


def build(url, page_title, name, terms, context, ref=None):
    """one award. context: what the page it's on says about everyone on it (a faculty, international entrance...)."""
    words = f"{terms} {context.get('intro', '')}"
    m = VALUE.search(terms)
    value = m.group(1) if m else ""
    line, lo, hi, cur = money_line(value, "CAD", dollar="CAD") if value else (None, None, None, None)
    endowment = re.search(r"valued at a portion of the (?:income|interest)[^.]{0,60}", terms, re.I)
    dom, intl = audience(terms, "CA")
    if context.get("international"):
        dom, intl = False, True
    plain = re.sub(r"(?i)\bdoctor of (medicine|pharmacy|dental|veterinary)\b|\bpharm\.?\s?d\b|\bjuris doctor\b|\bM\.?D\.? (degree|program)", "professional degree", terms)
    lv = set(levels_in(plain)) - {"language", "vocational", "school", "postdoc"}
    if "school" in levels_in(plain) and not lv:
        lv = {"bachelor"}  # "a student who graduated from high school" entering Memorial: an undergraduate
    levels = sorted(lv) or ["bachelor"]
    automatic = bool(re.search(r"automatically (?:be )?considered|no (separate |additional )?application (is )?(required|necessary)", words, re.I))
    applies = bool(re.search(r"\bapplication is required|must apply|apply (?:through|to|by|online)|application form|submit (?:an )?application", terms, re.I))
    nominated = bool(re.search(r"\b(?:on the )?recommendation of|nominat", terms, re.I))
    mode = "automatic" if automatic and not applies else "direct" if applies else "via_university" if nominated else "via_university"
    who = next((m for m in RESTRICT.finditer(terms) if required(terms, m)), None)
    stage = "entrance" if context.get("entrance") or re.search(r"\b(entering|entrance|first year of (?:study|university)|from high school)\b", terms, re.I) else "in_course"
    category = "bursary" if re.search(r"\bbursar", name, re.I) else category_of(name, default="") or category_of(terms)
    faculty = context.get("faculty") or ""
    # a single-award page can state its deadline ("Deadline ... March 1, 2027"); the yearly lists don't
    dm = re.search(r"\bdeadline\b[^.]{0,80}?((?:\d{1,2}\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)"
                   r"(?:\s+\d{1,2})?,?\s+20\d\d)", terms, re.I)
    deadline = parse_date(dm.group(1)) if dm else None
    deadline = deadline if deadline and deadline >= TODAY.isoformat()[:4] + "-01-01" else None
    closed = bool(re.search(r"\bapplication is (?:now )?closed\b", terms, re.I))  # "Deadline: This application is now closed"
    return record(
        SOURCE, ref or f"{url[len(BASE):].rstrip('/')}/{slugify(name, 60)}", name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", institution=INSTITUTION, provider_country="CA", host_countries=["CA"], levels=levels,
        fields=sorted(set(fields_in(f"{faculty} {name} {terms}"))) or ["any"], domestic_only=dom, intl_eligible=intl, category=category,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_note=value or (clean(endowment.group(0)) if endowment else None), deadline=deadline,
        application_mode=mode, requirements=requirements_in(terms), description=terms[:600] or None, eligibility=terms[:2000] or None,
        language="en",
        status="closed" if closed and not deadline else None,
        details={k: v for k, v in {"page": page_title or None, "faculty": faculty or None, "stage": stage,
                                   "endowed": True if endowment else None, "nominated": True if nominated and not applies else None,
                                   "restricted_to": clean(who.group(0))[:300] if who else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": dm.group(1) if deadline else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    s = BeautifulSoup(f.get(f"{BASE}/scholarships/site-map/"), "lxml")
    urls = sorted({(BASE + a["href"]) if a["href"].startswith("/") else a["href"] for a in s.select("a[href]")
                   if re.match(r"^(https://www\.mun\.ca)?/scholarships/[^#?]*$", a["href"])})
    print(f"site map: {len(urls)} pages", flush=True)
    records, rejected, by_name = [], [], {}
    key = lambda n: re.sub(r"[^a-z0-9]+", "", (n or "").lower())
    for url in urls:
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": url[len(BASE):], "name": None, "problems": [str(e)]})
            continue
        page = BeautifulSoup(html, "lxml")
        h1 = page.select_one("h1.page-title")
        title = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else ""
        blocks = page.select("div.memorial-basic-content") or [page]
        for b in blocks:
            for t in b(["script", "style"]):
                t.decompose()
        text = clean(" ".join(b.get_text(" ", strip=True) for b in blocks)) or ""
        intro = next((clean(p.get_text(" ", strip=True)) for b in blocks for p in b.find_all("p") if len(p.get_text(strip=True)) > 40), "") or ""
        faculty = title if re.search(r"^(Faculty|School|Grenfell|Labrador|Memorial Centre)", title or "") else ""
        context = {"faculty": faculty, "intro": intro, "entrance": "/entrance-scholarships/" in url,
                   "international": "/international-students/" in url}
        found = [e for b in blocks for e in entries(b, url)]
        if not found and "/entrance-scholarships/international-students/" in url:
            # names only, in a list: each is a scholarship international entrants are automatically considered for
            found = [(clean(li.get_text(" ", strip=True)), intro, url) for b in blocks for li in b.find_all("li")
                     if AWARD_WORDS.search(li.get_text()) and len(li.get_text(strip=True)) < 120]
        # a page about one award: its title names it (singular: "Schulich Leader Scholarship", not "Entrance scholarships and awards")
        if not found and title and AWARD_WORDS.search(title) and len(text) > 200 \
                and not re.search(r"(?i)\b(scholarships|awards|bursaries|prizes|fellowships|grants)\b", title):
            found = [(title, text[:3000], url)]
            text = f"{title} {text}"
        for name, terms, where in found:
            k = key(name)
            if k in by_name:  # listed again (the international page repeats awards from the faculty pages): one record
                r = by_name[k]
                if context["international"] and r.get("intl_eligible") is not True:
                    r["intl_eligible"], r["domestic_only"] = True, False
                    r["details"]["listed_for_international_students"] = url
                continue
            anchor = re.search(r"#(d\.en\.\d+)$", where)
            try:
                r = build(where, title, name, terms, context, ref=f"/{anchor.group(1)}" if anchor else None)
            except Exception as e:  # one entry that can't be read is left out, not the end of the run
                rejected.append({"source_ref": f"{url[len(BASE):]}{slugify(name or '', 60)}", "name": name, "problems": [f"unreadable: {e}"[:200]]})
                continue
            flat = norm_for_match(text).replace(" ", "")
            bad = check(r) + [f"evidence {k2}" for k2, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat]
            if bad:
                rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
                continue
            by_name[k] = r
            records.append(r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

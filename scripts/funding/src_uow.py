"""The University of Wollongong's scholarships: the graduate research scholarships (www.uow.edu.au/research/graduate-research/
scholarships/items/<award>.php, read from each page's facts: faculty, study area, student type and status, and its amount,
duration, application process, eligibility and closing date sections) and the coursework scholarships under
/study/scholarships/domestic/ and /international/ (read from a page's scholarship details table where it has one, otherwise
from its own text). Index, FAQ and guide pages are left out; the research pages published twice ("x.php" and "x-1.php")
are folded into one. Yearly closing dates written without a year ("23 May") are read as the next one. robots.txt has no
rule for these pages and sets no crawl-delay.
Usage: python3 -I src_uow.py [max_pages]
"""
import os
import re
import sys
import urllib.parse
from datetime import date

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, MONTHS, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, iso,
                    levels_in, money_line, nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds,
                    write)

SOURCE = "uow"
BASE = "https://www.uow.edu.au"
INSTITUTION = "University of Wollongong"
META = {"name": "The University of Wollongong's research and coursework scholarships", "url": f"{BASE}/study/scholarships/",
        "publisher": INSTITUTION, "source_type": "university", "country": "AU",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap under /research/graduate-research/scholarships/items/ "
                 "and /study/scholarships/"}
PAGE = re.compile(r"^https://www\.uow\.edu\.au/(research/graduate-research/scholarships/items/[^/]+\.php|study/scholarships/(domestic|international)/.+/)$")
# index, FAQ and guide pages under /study/scholarships/
NOT_AWARD = re.compile(r"/study/scholarships/(domestic|international)/((current|future)-student-scholarships|postgraduate|faqs|interview-award-process|"
                       r"country-coast-scholarship/schools|placement-grant/self-assessment-guide|"
                       r"lpdp|ge)/$")  # the last two describe outside governments' schemes (Indonesia's LPDP, Russia's GE), not UOW awards
ATSI_ONLY = re.compile(r"\b(be|are|you must be|must be|applicants must be|open to|available to|only for|for|identify as)\s+(an?\s+)?(australian\s+)?"
                       r"(aboriginal|torres strait island(er)?|indigenous australian|first nations)\b", re.I)
# "permanent humanitarian visa" is in every list of who counts as domestic, so "humanitarian" limits an award only in its name
GROUP = re.compile(r"\b(aboriginal|torres strait|indigenous|first nations|care leavers?|care[- ]experienced|estranged|asylum seekers?|refugees?|"
                   r"women|female|disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
ALTERNATIVES = re.compile(r"\b(attributes as listed below|educational challenges|under the following|one or more of the following|at least one of|"
                          r"any of the following|one of the following)\b", re.I)
NOT_HOME = re.compile(r"\bnot\s+(?:be\s+)?(?:an?\s+)?(?:australian|new zealand)\b", re.I)
REGIONAL = re.compile(r"\b(?:students?|school-leavers?|applicants?)\s+from\s+(?:an?\s+)?(?:high schools\s+(?:located\s+)?in\s+)?(?:defined\s+)?(?:inner\s+|outer\s+)?"
                      r"(?:regional|remote|rural)\b[^.;]{0,80}|\bresiden(?:cy|ce|t)\s+in\s+a\s+(?:regional|remote|rural)\s+area\b[^.;]{0,80}", re.I)
DAY_MONTH = re.compile(r"\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b(?!\s*,?\s*20\d\d)", re.I)


def next_yearly(day, month):
    for y in (TODAY.year, TODAY.year + 1):
        try:
            d = date(y, MONTHS[month.lower()], int(day))
        except ValueError:
            return None
        if d >= TODAY:
            return d.isoformat()
    return None


def closing_dates(text):
    """'International applications: 23 May and Domestic applications: 3 October' -> dated deadlines, each labelled; a full
    date as itself, a day and month alone as its next occurrence."""
    out = []
    for part in re.split(r"\s+and\s+(?=[A-Z])|;\s*", text or ""):
        label = re.match(r"^\s*([A-Z][\w ]{2,40}?)\s*:", part)
        when = parse_date(part)
        if not when:
            m = DAY_MONTH.search(part)
            when = next_yearly(m.group(1), m.group(2)) if m else None
        if when:
            out.append({"date": when, "label": clean(label.group(1)) if label else "Applications close"})
    return out


def limit_for(name, text, lead=""):
    if GROUP.search(name) or re.search(r"\bhumanitarian\b", name, re.I):
        return f"{name} (who it's for, from its name)"
    if ALTERNATIVES.search(text or ""):
        return None
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", text or "") if not re.search(r"\b(for example|e\.g\.|such as)\b", x, re.I))
    found = group_limit(name, kept, words=GROUP)
    if not found:
        m = REGIONAL.search(f"{kept} {lead or ''}")
        found = clean(m.group(0))[:300] if m else None
    return found


def countries(text):
    """'Bangladesh, Brazil, ... and Zimbabwe citizens' -> codes, when nearly all the names are countries."""
    parts = [re.sub(r"\s+(citizens?|nationals?)\.?$", "", x.strip(), flags=re.I) for x in re.split(r",\s*|\s+and\s+", text or "") if x.strip()]
    codes = []
    for p in parts:
        words = p.split()
        c = next((iso(" ".join(words[:n])) for n in range(len(words), 0, -1) if iso(" ".join(words[:n]))), None)
        codes.append(c)
    hits = [c for c in codes if c]
    return sorted(set(hits)) if parts and len(hits) >= 0.8 * len(parts) else []


def research_page(url, s, main, page_text, name):
    facts = {}
    for p in main.find_all("p"):  # <p><strong>Label: </strong>value</p>
        st = p.find("strong", recursive=False)
        first = next((c for c in p.contents if not (isinstance(c, str) and not c.strip())), None)
        if not st or first is not st:
            continue
        label = (clean(st.get_text(" ", strip=True)) or "").rstrip(":").strip().lower()
        value = clean(p.get_text(" ", strip=True)[len(st.get_text(" ", strip=True)):]) or ""
        if label and value and label not in facts and len(label) < 40:
            facts[label] = value
    sec, links = {}, []
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name == "h2":
                break
            parts.append(sib.get_text(" ", strip=True))
            links += [(clean(a.get_text(" ", strip=True)) or "", a["href"]) for a in sib.find_all("a", href=True)] if hasattr(sib, "find_all") else []
        if title not in sec:
            sec[title] = clean(" ".join(parts)) or ""
    sub = main.select_one("p.uw-masthead__subtitle")
    raw_close = sec.get("application closing date") or (re.sub(r"^\s*closing date:\s*", "", sub.get_text(" ", strip=True), flags=re.I) if sub else "")
    amount = sec.get("scholarship amount") or ""
    elig = sec.get("eligibility requirements") or sec.get("eligibility") or ""
    how = sec.get("application process") or ""
    lead = " ".join(clean(p.get_text(" ", strip=True)) for p in main.select("section p")[:3] if p.get_text(strip=True) and not p.find("strong"))[:600] or None
    who = (facts.get("student type") or "").lower()
    if who:
        intl = "international" in who
        dom = "domestic" in who and not intl
    else:
        dom, intl = audience(f"{elig} {lead or ''}", "AU")
    levels = sorted(set(levels_in(f"{name} {elig}")) - {"language", "vocational", "school", "bachelor"}) or ["phd"]
    status_text = facts.get("student status") or ""
    stage = "entrance" if "future" in status_text.lower() and "current" not in status_text.lower() else None
    fields = sorted(set(fields_in(f"{name} {facts.get('study area') or ''} {facts.get('faculty') or ''}"))) or ["any"]
    return dict(amount=amount, elig=elig, how=how, lead=lead, raw_close=raw_close, dom=dom, intl=intl, levels=levels, fields=fields,
                facts=facts, links=links, stage=stage, nationalities=nationalities_in(elig, "AU"))


def study_page(url, s, main, page_text, name):
    table = {}
    for tab in main.select("table"):
        rows = [[clean(c.get_text(" ", strip=True)) or "" for c in tr.find_all(["th", "td"])] for tr in tab.find_all("tr")]
        heads = [h.rstrip(":").strip().lower() for h in rows[0]] if rows else []
        if any(h in ("value", "total value", "total amount", "duration") for h in heads) and "component" not in heads:
            for i, h in enumerate(heads):  # a header row and a column under each heading
                col = [r[i] for r in rows[1:] if len(r) > i and r[i]]
                if col and h:
                    table.setdefault(h, "; ".join(dict.fromkeys(col)))
            continue
        for cells in rows:
            if len(cells) >= 2 and cells[0] and cells[0].lower() not in ("component",):
                table.setdefault(cells[0].rstrip(":").strip().lower(), cells[1])
    if table and not any(k.startswith(("total", "value", "citizenship", "application type", "commencement", "cohort")) for k in table):
        table = {}  # a table of something else (courses, campuses, offices)
    sec, links = {}, []
    for h in main.find_all(["h2", "h3"]):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            parts.append(" ".join(x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in sib.find_all(["p", "li"]) if not x.find(["p", "li"]))
                         if hasattr(sib, "find_all") and sib.find_all(["p", "li"]) else sib.get_text(" ", strip=True))
            links += [(clean(a.get_text(" ", strip=True)) or "", a["href"]) for a in sib.find_all("a", href=True)] if hasattr(sib, "find_all") else []
        if title and title not in sec:
            sec[title] = clean(" ".join(parts)) or ""
    h1 = main.find("h1")
    lead = next((clean(p.get_text(" ", strip=True)) for p in h1.find_all_next("p") if len(p.get_text(strip=True)) > 60), None) if h1 else None
    amount = next((v for k, v in table.items() if k.startswith(("total", "value"))), "")
    if not amount:  # a value without a dollar figure ("100% tuition fee waiver")
        m = re.search(r"[^.;]{0,80}\b(\d{1,3}% tuition fee (waiver|reduction)|tuition fee waiver)[^.;]{0,60}", " ".join(x for x in [lead, " ".join(sec.values())] if x), re.I)
        amount = clean(m.group(0)) if m else ""
    if not amount or not re.search(r"\$\s?\d|%", amount):  # the page's own words: the first sentence that gives a dollar value
        for sent in re.split(r"(?<=[.!?])\s+", " ".join(x for x in [lead, " ".join(sec.values())] if x)):
            if re.search(r"\$\s?\d", without_thresholds(sent)) and re.search(r"scholarship|payment|grant|valued|worth|up to|receive|award|salary|paid|earn", sent, re.I):
                amount = sent
                break
    elig = sec.get("eligibility") or sec.get("who can apply?") or sec.get("who is eligible?") or sec.get("eligibility criteria") or \
        sec.get("am i eligible?") or table.get("enrolment requirement") or table.get("enrolment requirements") or ""
    how = table.get("application type") or table.get("application requirements") or sec.get("how to apply?") or sec.get("how to apply") or \
        sec.get("application process") or sec.get("how do i apply?") or ""
    citizenship = table.get("citizenship requirements") or ""
    codes = countries(citizenship) if citizenship and not re.search(r"^international students?$", citizenship, re.I) else []
    if "/international/" in url:
        dom, intl = False, True
    else:
        dom, intl = audience(f"{elig} {citizenship} {lead or ''}", "AU")
        if NOT_HOME.search(elig):
            dom, intl = False, True
        if dom is None and "/domestic/" in url:  # filed under "Domestic student scholarships"
            dom, intl = True, False
    named = re.search(r"\s[-–]\s*([A-Z][\w ]+)$", name)
    if named and iso(named.group(1)):
        codes = codes or [iso(named.group(1))]
    enrol = re.split(r"\*|not eligible|excluding|exclusions?\b", table.get("enrolment requirement") or table.get("enrolment requirements") or "", flags=re.I)[0]
    levels = sorted(set(levels_in(f"{name} {enrol} {table.get('level of enrolment') or ''} {elig[:400]}")) - {"language", "school"})
    fields = sorted(set(fields_in(name))) or ["any"]
    return dict(amount=amount, elig=elig, how=how, lead=lead, raw_close="", dom=dom, intl=intl, levels=levels, fields=fields, facts=table,
                links=links, stage=None, nationalities=codes or nationalities_in(elig, "AU"), sections=sec)


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1") or s.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name or NOT_AWARD.search(url):
        return None, page_text
    research = "/research/graduate-research/" in url
    d = (research_page if research else study_page)(url, s, main, page_text, name)
    if research and not (d["amount"] or d["elig"] or d["how"]):
        return None, page_text
    if not research and not (d["amount"] or d["facts"]):
        return None, page_text
    amount = d["amount"]
    line, lo, hi, cur = money_line(without_thresholds(amount), "AUD", dollar="AUD") if re.search(r"\$\s?\d", without_thresholds(amount)) else (None, None, None, None)
    words = " ".join(x for x in [d["lead"], d["elig"], d["how"]] if x)
    dom, intl = d["dom"], d["intl"]
    if ATSI_ONLY.search(d["elig"] or "") or re.search(r"\b(aboriginal|torres strait|indigenous)\b", name, re.I):
        dom, intl = True, False
    deadlines = closing_dates(d["raw_close"]) if d["raw_close"] else []
    raw_all = " ".join(x for x in [d["raw_close"], d["how"], d["lead"]] if x)
    if not deadlines:  # a dated close in the page's own words ("applications close 31 October 2026")
        m = re.search(r"\b(?:applications?|nominations?)\s+(?:will\s+)?close[sd]?(?:\s+on)?:?\s+([^.;]{4,40}?20\d\d)", raw_all, re.I)
        when = parse_date(m.group(1)) if m else None
        if when:
            deadlines = [{"date": when, "label": "Applications close"}]
            d["raw_close"] = m.group(1)
    rolling = bool(re.search(r"\b(open all year|ongoing|until (it is |they are )?filled|year[- ]round|rolling)\b", raw_all, re.I))
    automatic = bool(re.search(r"no application is required|no separate application|automatically (be )?(considered|made available|assessed|awarded)|"
                               r"do not need to apply|don't need to apply", words, re.I))
    apply_link = None
    for text, href in d["links"]:
        href = urllib.parse.urljoin(url, href.strip()).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|application", text, re.I) and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(page_text) if EMAIL.fullmatch(e.rstrip(".")) and e.lower().endswith("uow.edu.au")})[:3]
    category = category_of(name, default="") or category_of(f"{name} {amount}")
    if re.search(r"\b(fee reduction|tuition fee reduction|discount)\b", amount, re.I) or re.search(r"\bdiscount\b", name, re.I):
        category = "tuition_discount"
    if re.search(r"tuition fee waiver", amount, re.I):
        category = "fee_waiver"
    if re.search(r"\b(payment|grant)\b", name, re.I):
        category = "grant"
    if re.search(r"\bcadetship\b", name, re.I):
        category = "work_study"
    ref = url.split("/scholarships/", 1)[-1].strip("/").removesuffix(".php").replace("/", "--")
    evidence = {k: v for k, v in {"name": name, "amount": amount if (lo or hi) else None,
                                  "deadline": d["raw_close"] if deadlines and d["raw_close"] else None}.items() if v}
    return record(
        SOURCE, ref, name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=d["levels"], fields=d["fields"], domestic_only=dom,
        intl_eligible=intl, nationalities=d["nationalities"], category=category, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(amount) if (lo or hi) else None, amount_note=(amount or "")[:400] or None, deadline=None, deadlines=deadlines, rolling=rolling,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=d["lead"],
        eligibility=d["elig"] or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"key_information": d["facts"] or None, "how_to_apply": d["how"] or None, "closing_date_text": d["raw_close"] or None,
                                   "stage": d["stage"], "restricted_to": limit_for(name, d["elig"], d["lead"])}.items() if v},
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
        ref = url.split("/scholarships/", 1)[-1].strip("/").removesuffix(".php").replace("/", "--")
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
            why = ("a page about an outside government's scheme (Indonesia's LPDP, Russia's GE), not a UOW award" if re.search(r"/(lpdp|ge)/$", url)
                   else "not an award page (an index, FAQ or guide)" if NOT_AWARD.search(url) else "not an award page (no value or scholarship details)")
            rejected.append({"source_ref": ref, "name": None, "problems": [why]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:  # research pages published twice ("x" and "x-1"): one is kept
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

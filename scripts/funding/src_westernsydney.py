"""Western Sydney University's scholarships: every page in the site's sitemap under /scholarships/all-scholarships/ (each
donor or university scholarship: its type and group, value, eligibility criteria with citizenship, enrolment and program
requirements, and its application and selection process) and the international scholarships under
/international/applying/fees-and-costs/scholarships/ (eligibility, programs, benefits, application period). Domestic
scholarships are applied for through the scheme their type names (High Potential, Equity, Indigenous, Humanitarian),
whose pages carry the dates. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_westernsydney.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "westernsydney"
BASE = "https://www.westernsydney.edu.au"
INSTITUTION = "Western Sydney University"
META = {"name": "Western Sydney University's scholarships", "url": f"{BASE}/scholarships", "publisher": INSTITUTION, "source_type": "university",
        "country": "AU", "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap under /scholarships/all-scholarships/ "
                                  "and /international/applying/fees-and-costs/scholarships/"}
PAGE = re.compile(r"^https://www\.westernsydney\.edu\.au/(scholarships/all-scholarships/[^/]+|international/applying/fees-and-costs/scholarships/(?!faqs$)[^/]+)$")
NAV = {"quick links", "discover", "studying", "applying", "arriving", "life at western", "life beyond"}
ATSI_ONLY = re.compile(r"\b(be|are|you must be|must be|applicants must be|open to|available to|only for|for|identify as)\s+(an?\s+)?(australian\s+)?"
                       r"(aboriginal|torres strait island(er)?|indigenous australian|first nations)\b", re.I)
# "permanent humanitarian visa" is in every list of who counts as domestic: "humanitarian" limits an award only by its type or name
GROUP = re.compile(r"\b(aboriginal|torres strait|indigenous|first nations|care leavers?|care[- ]experienced|estranged|asylum seekers?|refugees?|"
                   r"women|female|disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
ALTERNATIVES = re.compile(r"\b(one or more of the following|at least one of|any of the following|one of the following|under the following)\b", re.I)
REGIONAL = re.compile(r"\b(?:have\s+)?(?:lived|live|living|reside|resided|residing|residency)\s+in\s+(?:an?\s+)?(?:rural|regional|remote|"
                      r"Australian Statistical Geography Standard|ASGS)[^.;]{0,120}|\b(?:students?|applicants?)\s+from\s+(?:an?\s+)?(?:rural|regional|remote)\b[^.;]{0,80}", re.I)
CLOSE = re.compile(r"\b(?:will\s+)?close(?:s|d)?(?:\s+on)?:?\s+((?:\w+day\s+)?\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+20\d\d)", re.I)


HEADINGS = {"value", "eligibility criteria", "eligibility", "application and selection process", "application and selection criteria",
            "continuing eligibility criteria", "duration", "benefits", "programs", "program", "eligible programs", "criteria", "scholarship conditions",
            "application period", "benefits and programs"}


def is_heading(el):
    """an h2 or h3, or a paragraph that is only a bold known heading ("<p><strong>Value</strong></p>")."""
    if el.name in ("h2", "h3"):
        return True
    if el.name == "p":
        st = el.find("strong")
        t = clean(el.get_text(" ", strip=True)) or ""
        return bool(st) and t == (clean(st.get_text(" ", strip=True)) or "") and t.lower().rstrip(":") in HEADINGS
    return False


def blocks(main):
    """{heading: (text, [links])}: everything after a heading up to the next one, in document order (the international
    pages nest each heading in its own component; some pages use h3 or a bold paragraph), list items ending in semicolons."""
    out, title, parts, links = {}, None, [], []

    def close():
        if title and title not in NAV and title not in out:
            out[title] = (clean(" ".join(parts)) or "", links)

    for el in main.find_all(["h2", "h3", "p", "li", "a"]):
        if is_heading(el):
            close()
            title, parts, links = (clean(el.get_text(" ", strip=True)) or "").lower().rstrip(":"), [], []
        elif title is None:
            continue
        elif el.name == "a":
            if el.get("href"):
                links.append((clean(el.get_text(" ", strip=True)) or "", el["href"].strip()))
        elif not el.find(["p", "li"]):
            parts.append(el.get_text(" ", strip=True) + (";" if el.name == "li" else ""))
    close()
    return out


def labelled(text):
    """'Citizenship: ... Enrolment: ... Program/s: ...' -> {label: text}"""
    out = {}
    marks = list(re.finditer(r"\b(Citizenship|Enrolment|Program/s|Programs?|Additional|Confirmation of Identity|Employment opportunities)\s*:", text or ""))
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
        out.setdefault(m.group(1).lower(), clean(text[m.end():end]).strip(" ;") or "")
    return out


def limit_for(name, kind, text):
    if re.search(r"\bindigenous\b", kind, re.I):
        return f"Aboriginal and Torres Strait Islander students (scholarship type: {kind})"
    if re.search(r"refugee|asylum", kind, re.I):
        return f"{kind.split('-', 1)[-1].strip()}s (scholarship type: {kind})"
    if GROUP.search(name) or re.search(r"\bhumanitarian\b", name, re.I):
        return f"{name} (who it's for, from its name)"
    if ALTERNATIVES.search(text or ""):
        return None
    text = re.sub(r"\bor\s*;+\s*", "or ", text or "", flags=re.I)  # "... (REAS) OR ;; be offered ...": one item, two ways in
    # an example, a preference, or a group named as one alternative ("ATAR 80 or 80% in the Indigenous Entry Program") is no limit
    kept = " ".join(x for x in re.split(r"(?<=[.;])\s+", text or "") if not re.search(r"\b(for example|e\.g\.|such as|prefer\w*|priority)\b", x, re.I)
                    and not re.search(r"\bor\b[^.;]{0,60}\b(indigenous|aboriginal|torres strait|refugee|women|female)\b|"
                                      r"\b(indigenous|aboriginal|torres strait|refugee)\b[^.;]{0,60}\bor\b", x, re.I))
    found = group_limit(name, kept, words=GROUP)
    if not found:
        m = REGIONAL.search(kept)
        found = clean(m.group(0))[:300] if m else None
    return found


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "header"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name:
        return None, page_text
    b = blocks(main)
    intl_page = "/international/" in url
    kind = group = ""
    for st in main.select("p > strong"):
        t = clean(st.get_text(" ", strip=True)) or ""
        m = re.match(r"^Scholarship (Type|Group):\s*(.+)$", t)
        if m:
            kind, group = (m.group(2), group) if m.group(1) == "Type" else (kind, m.group(2))
    value = (b.get("value") or b.get("benefits") or b.get("benefits and programs") or b.get("benefits and programs") or ("", []))[0]
    if not value and intl_page:
        value = next((t for k, (t, _) in b.items() if k.startswith("benefits")), "")
    elig_text = (b.get("eligibility criteria") or b.get("eligibility") or b.get("criteria") or ("", []))[0]
    if intl_page and b.get("criteria"):
        elig_text = " ".join(x for x in [(b.get("eligibility") or ("", []))[0], b["criteria"][0]] if x)
    how, how_links = b.get("application and selection process") or b.get("application and selection criteria") or ("", [])
    period = (b.get("application period") or ("", []))[0]
    if not value and not elig_text:
        return None, page_text
    lab = labelled(elig_text)
    line, lo, hi, cur = money_line(without_thresholds(value), "AUD", dollar="AUD") if re.search(r"\$\s?\d", without_thresholds(value)) else (None, None, None, None)
    if intl_page:
        dom, intl = False, True
    else:
        dom, intl = audience(lab.get("citizenship") or elig_text, "AU")
    if ATSI_ONLY.search(elig_text) or re.search(r"\bindigenous\b", kind, re.I) or re.search(r"\b(aboriginal|torres strait|indigenous)\b", name, re.I):
        dom, intl = True, False
    program = lab.get("program/s") or lab.get("programs") or lab.get("program") or (b.get("programs") or b.get("eligible programs") or b.get("program") or ("", []))[0]
    levels = sorted(set(levels_in(f"{name} {lab.get('enrolment') or ''} {program}")) - {"language", "school"})
    words = " ".join(x for x in [elig_text, how, period] if x)
    m = CLOSE.search(f"{how} {period} {page_text if not intl_page else ''}")
    raw_close = m.group(1) if m else None
    closes = parse_date(raw_close) if raw_close else None
    rolling = bool(re.search(r"open until (they are )?filled|until (they are |the scholarships are )?(filled|allocated)|open all year|ongoing", f"{how} {period}", re.I))
    automatic = bool(re.search(r"not necessary|no (separate )?(scholarship )?application (is )?(required|needed|necessary)|automatically (be )?(considered|assessed)", words, re.I))
    apply_link = None
    for text, href in how_links:
        href = urllib.parse.urljoin(url, href).replace(" ", "%20")
        if re.match(r"^https?://[^\s]+$", href) and re.search(r"\bapply\b|how to apply|scholarship page|application", text, re.I) and not href.lower().endswith((".pdf", ".doc", ".docx")):
            apply_link = href
            break
    stage = "entrance" if re.search(r"\bnew students?\b|commencing", lab.get("enrolment") or elig_text[:300], re.I) else \
        "in_course" if re.search(r"\b(current|continuing) students?\b", lab.get("enrolment") or "", re.I) else None
    category = category_of(name, default="") or category_of(f"{name} {value}")
    if re.search(r"tuition fee waiver|tuition fees? (reduction|discount)|% (of )?(the )?tuition", value, re.I):
        category = "tuition_discount"
    sponsor_blurb = next((t for k, (t, _) in b.items() if k not in ("value", "eligibility criteria", "continuing eligibility criteria",
                                                                   "application and selection process", "application and selection criteria",
                                                                   "duration", "criteria", "eligibility", "benefits", "programs", "program",
                                                                   "eligible programs", "scholarship conditions", "application period",
                                                                   "benefits and programs") and len(t) > 80), None)
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(page_text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    ref = url.rstrip("/").rsplit("/", 1)[-1] if not intl_page else "international-" + url.rstrip("/").rsplit("/", 1)[-1]
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_close if closes else None}.items() if v}
    return record(
        SOURCE, ref, name=name, url=url, apply_url=apply_link or url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        provider_country="AU", institution=INSTITUTION, host_countries=["AU"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {program}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {elig_text}", "AU"), category=category, amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None, amount_note=(value or "")[:400] or None,
        deadline=closes, deadlines=[{"date": closes, "label": "Applications close"}] if closes else [], rolling=rolling,
        application_mode="automatic" if automatic else "direct", requirements=requirements_in(words), description=sponsor_blurb,
        eligibility=elig_text or None, contact_emails=emails, language="en",
        details={k: v for k, v in {"scholarship_type": kind or None, "scholarship_group": group or None, "requirements": lab or None,
                                   "how_to_apply": how or None, "application_period": period or None,
                                   "continuing_eligibility": (b.get("continuing eligibility criteria") or ("", []))[0] or None, "stage": stage,
                                   "restricted_to": limit_for(name, kind, elig_text)}.items() if v},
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
        ref = url.rstrip("/").rsplit("/", 1)[-1]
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no value or eligibility)"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            folded += 1
            continue
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} duplicate pages folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

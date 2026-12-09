"""The University of Sussex's scholarship database (www.sussex.ac.uk/study/fees-funding): the browse pages for
undergraduate, Masters and PhD funding (15 a page, followed to the last page) and each award's own page. A page has
the same parts throughout: a short summary, what you get, the type of award (fee reduction, cash, studentship), who
funds it, who is and isn't eligible, how many awards there are, the deadline and how to apply (many Masters
scholarships are applied automatically to eligible offer-holders). robots.txt disallows nothing on these pages.
Usage: python3 -I src_sussex.py
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, html_text, iso, money_line,
                    parse_date, record, write)

SOURCE = "sussex"
BASE = "https://www.sussex.ac.uk"
BROWSE = {"bachelor": f"{BASE}/study/fees-funding/undergraduate-scholarships/browse", "master": f"{BASE}/study/fees-funding/masters-scholarships/browse",
          "phd": f"{BASE}/study/fees-funding/phd-funding/browse"}
META = {"name": "The University of Sussex's scholarship database", "url": f"{BASE}/study/fees-funding/masters-scholarships",
        "publisher": "University of Sussex", "source_type": "university", "country": "GB",
        "terms": "robots.txt disallows nothing on these pages; awards reached from the database's browse pages"}
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
DATE = rf"\d{{1,2}}(?:st|nd|rd|th)? (?:{MONTHS}),? 20\d\d"
COVERS = {"tuition": r"tuition", "stipend": r"stipend|living costs|maintenance|living allowance", "travel": r"flights?|airfare|travel",
          "visa": r"\bvisa\b", "housing": r"accommodation", "insurance": r"insurance"}
SPECIAL = re.compile(r"\b(heritage|ethnic\w*|refugees?|asylum|sanctuary|forced migra\w*|care[- ]experienced|care leavers?|estranged|young carers?)\b", re.I)
WHO_FROM = re.compile(r"\b(?:a |be a )?(?:nationals?|citizens?|domiciled|residents?|permanent residents?)\s+(?:of|in)\s+([^.;\n]+)", re.I)


def cut(s, n):
    s = clean(s) if s else None
    return s[:n] if s else None


def names_in(sentence):
    out = []
    for part in re.split(r",|;|\band\b|\bor\b", sentence):
        code = iso(part.strip(" .()'’"))
        if code and code not in out:
            out.append(code)
    return out


def sections(main):
    """h3 heading -> its text, in page order; the summary before the first h3 under 'Summary'."""
    out, current = {}, "Summary"
    h2 = main.select_one("h2")
    start = h2 if h2 else main
    for el in start.next_elements:
        name = getattr(el, "name", None)
        if name == "h3":
            current = clean(el.get_text(" ", strip=True))
            continue
        if name in ("script", "style"):
            continue
        if isinstance(el, str) and el.strip() and not any(getattr(p, "name", None) in ("script", "style", "h2", "h3") for p in el.parents):
            out.setdefault(current, []).append(el.strip())
    return {k: "\n".join(v) for k, v in out.items()}


def parse(url, html, level):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s.body
    h2 = main.select_one("h2")
    title = clean(h2.get_text(" ", strip=True)) if h2 else None
    if not title:
        return None
    sec = sections(main)
    gets = sec.get("What you get", "")
    kind = sec.get("Type of award", "")
    funder = sec.get("Funding type", "")
    elig = sec.get("Eligibility", "")
    summary = sec.get("Summary", "")
    if not (gets or elig):
        return None
    name = title  # the year stays: the same award has a page for each intake ("Sussex Alumni Scholarship (2026)", "(2027)")
    who, _, not_who = elig.partition("Who isn’t eligible") if "Who isn’t eligible" in elig else elig.partition("Who isn't eligible")
    countries = []
    for m in WHO_FROM.finditer(f"{summary}\n{who}"):
        countries += [c for c in names_in(m.group(1)) if c not in countries]
    countries = [c for c in countries if c != "GB"]
    line, lo, hi, cur = money_line(gets, "GBP", dollar=None) if gets else (None, None, None, None)
    deadline_text = sec.get("Deadline", "")
    dm = re.search(DATE, deadline_text)
    deadline = parse_date(re.sub(r"(\d)(st|nd|rd|th)", r"\1", dm.group(0)).replace(",", "")) if dm else None
    rolling = bool(re.search(r"no deadline|rolling|until all .* allocated|ongoing", deadline_text, re.I))
    domestic, intl = audience(f"{summary}\n{who}", "GB")
    if re.search(r"['‘’\"]overseas['‘’\"]\s+for fee purposes|overseas fee", f"{summary}\n{who}", re.I):
        domestic, intl = False, True
    elif re.search(r"['‘’\"]home['‘’\"]\s+for fee purposes|home fee|UK fee status", f"{summary}\n{who}", re.I) and not re.search(r"overseas", f"{summary}\n{who}", re.I):
        domestic, intl = True, False
    if countries and domestic is None:
        domestic, intl = False, True
    automatic = bool(re.search(r"applied automatically|awarded automatically|do not need to apply|don't need to apply", sec.get("How to apply", ""), re.I))
    category = ("tuition_discount" if re.search(r"reduction|discount|waiver", kind, re.I) else "studentship" if re.search(r"studentship", f"{kind} {name}", re.I)
                else "bursary" if re.search(r"bursary", f"{kind} {name}", re.I) else category_of(name))
    covers = sorted(k for k, rx in COVERS.items() if re.search(rx, gets, re.I))
    special = next((x for x in re.split(r"(?<=[.;:])\s+|\n", who) if SPECIAL.search(x)
                    and not re.search(r"encourag|welcom|particularly|priority|preference|research|stud(?:y|ies)\b|heritage (?:sector|organisation|industr)", x, re.I)), None)
    emails = sorted({e for e in EMAIL.findall(sec.get("Contact us", "")) if not re.match(r"^[a-z]+\.[a-z]+@", e)})
    status = "closed" if deadline and deadline < TODAY.isoformat() else None
    return record(
        SOURCE, "/" + url.rstrip("/").rsplit("/", 1)[-1].split("-", 1)[0] + "-" + level, name=name, url=url, apply_url=url, source_url=url,
        sponsor="University of Sussex", provider_type="university", institution="University of Sussex", provider_country="GB", host_countries=["GB"],
        levels=[level], fields=fields_in(f"{name}\n{summary}") or ["any"], nationalities=countries if not domestic else [],
        domestic_only=domestic, intl_eligible=intl, category=category, application_mode="automatic" if automatic else "direct",
        covers=covers, full_funding=True if {"tuition", "stipend"} <= set(covers) else None,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=line,
        deadline=deadline, rolling=rolling and not deadline, status=status, eligibility=cut(who, 2000), description=cut(summary, 800),
        contact_emails=emails, language="en",
        details={k: v for k, v in {"type_of_award": kind or None, "funded_by": funder or None, "what_you_get": cut(gets, 600),
                                   "not_eligible": cut("; ".join(x.rstrip(".;") for x in not_who.split("\n") if x.strip()), 800) if not_who else None,
                                   "places": cut(sec.get("Number of scholarships available"), 120),
                                   "how_to_apply": cut(sec.get("How to apply"), 600), "deadline_note": cut(deadline_text, 200),
                                   "restricted_to": cut(special, 300) if special else None}.items() if v},
        evidence={k: v for k, v in {"name": title, "amount": line, "deadline": dm.group(0) if dm else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5)
    records, rejected, seen = [], [], set()
    for level, first in BROWSE.items():
        pages, queue = set(), [first]
        views = []
        while queue:
            page = queue.pop(0)
            if page in pages:
                continue
            pages.add(page)
            try:
                html = f.get(page)
            except (HTTPError, Blocked) as e:
                rejected.append({"source_ref": page, "name": None, "problems": [str(e)]})
                continue
            for a in BeautifulSoup(html, "lxml").select("a[href]"):
                u = urllib.parse.urljoin(page, a["href"]).split("#")[0]
                if "/view/" in u and u.startswith(first.rsplit("/browse", 1)[0]) and u not in views:
                    views.append(u)
                elif re.search(r"/browse/page/\d+$", u) and u.startswith(first) and u not in pages:
                    queue.append(u)
        for u in views:
            try:
                html = f.get(u)
            except (HTTPError, Blocked) as e:
                rejected.append({"source_ref": u, "name": None, "problems": [str(e)]})
                continue
            r = parse(u, html, level)
            if not r or r["source_ref"] in seen:
                continue
            seen.add(r["source_ref"])
            bad = check(r, html_text(html) or "")
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        print(f"{level}: {len(pages)} browse pages, {len(views)} awards")
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

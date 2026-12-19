"""Carleton University's (Ottawa) Awards Database (carleton.ca/awards/awards/scholarships/awards-db/): one page lists every
undergraduate award the Awards and Financial Aid office runs, one table row each. Each row's link carries the award's
terms (data-description), its type (bursary, scholarship, departmental, athletic, entrance, Indigenous, disability), its
programs, extra tags and whether it needs an application, plus the paragraph the page shows on how students are
considered (data-message). Values appear in the terms when the award states one ("Value $2,000"). robots.txt allows
everything ("Disallow:" with no path).
Usage: python3 -I src_carleton.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Fetcher, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line, norm_for_match, record,
                    requirements_in, slugify, without_thresholds, write)

SOURCE = "carleton"
PAGE = "https://carleton.ca/awards/awards/scholarships/awards-db/"
INSTITUTION = "Carleton University"
META = {"name": "Carleton University's Awards Database", "url": PAGE, "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt (carleton.ca) disallows nothing; the database's own page lists every award"}
GROUP_CA = re.compile(r"\b(indigenous|first nations|métis|metis|inuit|aboriginal|women(?!['’]s)|female|black|refugees?|"
                      r"disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
BY_TYPE = {"Awards for Indigenous Students": "Indigenous students (First Nations, Inuit and Métis)",
           "Awards for Students with Disabilities": "students with a disability",
           "Athletic Award": "student athletes on Carleton Ravens varsity teams"}
LINK = re.compile(r'href="(https?://[^"]+)"')
# the sentences about who receives an award; the donor's history ("Established in 1952 by the Canadian Federation of University
# Women", "Endowed in memory of ...") is not about who can receive it
RECIPIENT = re.compile(r"\b(awarded|recipients?|eligible|eligibility|must|open to|available to|candidates?|applicants?|students?)\b", re.I)
HISTORY = re.compile(r"^(established|endowed|created|revised|named|it is named|funded|donated|made possible|in memory|in honour|in honor|"
                     r"this (scholarship|bursary|award|prize|fund) (was|is|has been) (established|endowed|created|named|made possible))\b", re.I)


# a group named as a field of interest or a cap, and organisations and surnames that only look like a group
NOT_GROUP = re.compile(r"\b(maximum of (one|\w+) recipients?|a maximum of one|psychology of women|in the area of|interest in)\b", re.I)
NAMES_NOT_GROUPS = re.compile(r"(Canadian\s+)?Fed(eration|\.)\s+of\s+University\s+Women|National\s+Council\s+of\s+Women|"
                              r"Daughters\s+of\s+the\s+American\s+Revolution|Sons\s+of\s+Maxwell|\b(in|of)\s+Indigenous\s+(and\s+\w+\s+)?Studies\b|\b[A-Z][a-z]+\s+Black\b(?=\s+(Scholarship|Bursary|Award|Prize|Memorial|Fund))")


def sentences(text):
    return [x.strip() for x in re.split(r"(?<=[.!?])\s+(?=[A-Z\"“(])", text or "") if x.strip()]


def about_recipients(text):
    return " ".join(NAMES_NOT_GROUPS.sub("", x) for x in sentences(text) if RECIPIENT.search(x) and not HISTORY.search(x) and not NOT_GROUP.search(x))


def awards(html):
    s = BeautifulSoup(html, "lxml")
    for a in s.select("a.award-title[data-name]"):
        msg_html = a.get("data-message") or ""
        yield {"name": clean(a.get("data-name")), "terms": clean(a.get("data-description")) or "", "type": clean(a.get("data-type")) or "",
               "program": clean(a.get("data-program")) or "", "tags": clean(a.get("data-terms")) or "",
               "application": clean(a.get("data-application")) or "", "message": clean(BeautifulSoup(msg_html, "lxml").get_text(" ", strip=True)) or "",
               "links": LINK.findall(msg_html)}


def page_text(html):
    """what the page holds: its visible text and every award's data attributes (the page shows these when a row is opened)."""
    s = BeautifulSoup(html, "lxml")
    parts = [s.get_text(" ", strip=True)]
    for a in s.select("a.award-title"):
        parts += [v for k, v in a.attrs.items() if k.startswith("data-") and isinstance(v, str)]
    return norm_for_match(" ".join(parts)).replace(" ", "")


def build(a):
    name, terms, typ, tags = a["name"], a["terms"], a["type"], a["tags"]
    line, lo, hi, cur = money_line("\n".join(sentences(without_thresholds(terms))), "CAD", dollar="CAD")
    if "bursar" in typ.lower():
        category = "bursary"
    elif "scholarship" in typ.lower():
        category = category_of(name)
    else:
        category = category_of(name, default="scholarship")
    entrance = "entrance" in typ.lower() or tags.lower() in ("new student", "new students")
    dom, intl = audience(terms, "CA")
    who = [BY_TYPE[typ]] if typ in BY_TYPE else []
    if re.search(r"\bfemale\b", tags, re.I) and "women" not in " ".join(who):
        who.append("women")
    limit = group_limit(NAMES_NOT_GROUPS.sub("", name), about_recipients(terms), words=GROUP_CA)
    if limit and limit.endswith("(who it's for, from its name)"):
        limit = f"{name} (who it's for, from its name)"
    if limit and limit not in who:
        who.append(limit)
    if a["application"] == "Yes":
        mode = "via_university"
    elif typ == "Departmental Award":
        mode = "nomination"
    else:
        mode = "automatic"
    levels = sorted(set(levels_in(f"{terms} {a['program']}")) & {"bachelor", "master", "phd"}) or ["bachelor"]
    program = a["program"] if a["program"] and a["program"] != "All" else None
    apply_url = next((u for u in a["links"] if "carleton.ca" in u), PAGE)
    return record(
        SOURCE, "/" + slugify(name, 90), name=name, url=f"{PAGE}#{slugify(name, 90)}", apply_url=apply_url, source_url=PAGE,
        sponsor=INSTITUTION, provider_type="university", institution=INSTITUTION, provider_country="CA", host_countries=["CA"], levels=levels,
        fields=fields_in(f"{name} {program or ''} {terms}") or ["any"], domestic_only=dom, intl_eligible=intl, category=category,
        application_mode=mode, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=line if (lo or hi) else None,
        requirements=requirements_in(terms) or None, eligibility=terms[:2000] or None, description=terms[:600] or None, language="en",
        details={k: v for k, v in {"stage": "entrance" if entrance else "in_course", "award_type": typ or None, "programs": program,
                                   "tags": tags if tags and tags != "N/A" else None, "application_required": a["application"] or None,
                                   "how_to_apply": a["message"][:800] or None,
                                   "need_based": True if re.search(r"financial need|financial assistance", terms, re.I) or "bursar" in typ.lower() else None,
                                   "restricted_to": "; ".join(who) if who else None}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": line if (lo or hi) else None}.items() if v},
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=2.0)
    html = f.get(PAGE)
    flat = page_text(html)
    records, rejected, seen = [], [], set()
    for a in awards(html):
        if not a["name"]:
            continue
        r = build(a)
        if r["source_ref"] in seen:
            continue
        seen.add(r["source_ref"])
        bad = check(r) + [f"evidence {k}" for k, q in r["evidence"].items() if q and norm_for_match(q).replace(" ", "") not in flat]
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

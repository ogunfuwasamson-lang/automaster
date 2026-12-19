"""École de technologie supérieure's (ÉTS, Montréal) scholarships (www.etsmtl.ca/en/ets/bourses/<award> in the sitemap):
one page per internal and external scholarship for its master's and doctoral students, with labelled sections: Study
programs, Legal status (Canadian citizen, Permanent resident, International student: who may apply), Deadlines, the
description, Amount and duration, Eligibility criteria, Selection criteria and Required documents. The English pages
are read (the French ones are the same awards). robots.txt has no rule for these pages.
Usage: python3 -I src_ets.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, category_of, check, clean, group_limit, money_line, parse_date, record,
                    requirements_in, write)

SOURCE = "ets"
BASE = "https://www.etsmtl.ca"
INSTITUTION = "École de technologie supérieure (ÉTS)"
META = {"name": "ÉTS's scholarships", "url": f"{BASE}/en/ets/bourses", "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt has no rule for these pages; every scholarship page in the sitemap (English)"}
PAGE = re.compile(r"^https://www\.etsmtl\.ca/en/ets/bourses/[a-z0-9-]+$")
SECTIONS = ["Study programs", "Legal status", "Deadlines", "Learn more", "Questions?", "Amount and duration", "Eligibility criteria",
            "Selection criteria", "Required documents", "Application", "How to apply"]
LEVEL = [("bachelor", r"baccalauréat|bachelor|undergraduate"), ("master", r"maîtrise|master"), ("phd", r"doctorat|doctoral|ph\.?d"),
         ("postdoc", r"postdoc|post-doc")]


def sitemap_urls(f):
    urls, queue, seen = set(), [f"{BASE}/sitemap.xml"], set()
    while queue and len(seen) < 60:
        sm = queue.pop(0).replace("&amp;", "&")
        if sm in seen:
            continue
        seen.add(sm)
        try:
            body = f.get(sm)
        except (Blocked, HTTPError):
            continue
        locs = [u.strip().replace("&amp;", "&") for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        (queue.extend if "<sitemapindex" in body else urls.update)(locs)
    return sorted(u for u in urls if PAGE.match(u))


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s.select("script, style, noscript, nav, header, footer"):
        t.extract()
    h1 = s.find("h1")
    main = s.find("main") or s.body
    if not h1 or not main:
        return None, ""
    name = clean(h1.get_text(" ", strip=True))
    lines = [clean(x) for x in main.get_text("\n", strip=True).split("\n")]
    lines = [x for x in lines if x]
    if name in lines:
        lines = lines[lines.index(name) + 1:]
    sec, cur = {"": []}, ""
    for x in lines:
        if x in SECTIONS:
            cur = x
            sec.setdefault(cur, [])
            continue
        sec.setdefault(cur, []).append(x)
    if "Legal status" not in sec and "Amount and duration" not in sec:
        return None, ""
    page_text = "\n".join([name] + lines)
    status = " ".join(sec.get("Legal status", []))
    citizen, pr, intl_ok = "Canadian citizen" in status, "Permanent resident" in status, "International student" in status
    if intl_ok:
        dom, intl = False, True
    elif citizen or pr:
        dom, intl = True, False
    else:
        dom, intl = None, None
    programs = " ".join(sec.get("Study programs", []))
    levels = [k for k, rx in LEVEL if re.search(rx, programs, re.I)] or ["master", "phd"]
    # the description sits after "Learn more"/"Questions?" (a contact line), before "Amount and duration"
    about = " ".join(x for x in sec.get("Learn more", []) + sec.get("Questions?", [])
                     if len(x) >= 40 and "@" not in x and not re.match(r"^(Info[- ]ÉTS|Consult|Contact|Write to|External scholarship)", x))
    amount = "\n".join(sec.get("Amount and duration", []))
    line, lo, hi, cur_ = money_line(amount, "CAD", dollar="CAD") if re.search(r"\d", amount) else (None, None, None, None)
    deadlines = sec.get("Deadlines", [])
    dl_text = " ".join(deadlines)
    deadline = parse_date(re.sub(r"\s*\(.*?\)", "", deadlines[0])) if deadlines else None
    if not deadline:
        m = re.search(r"\b(?:between\s+\w+\s+\d{1,2}\s+and\s+)?((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4})", dl_text)
        deadline = parse_date(m.group(1)) if m else None
    closed = bool(re.search(r"competition closed", dl_text, re.I))
    elig = "\n".join(sec.get("Eligibility criteria", []))
    text = "\n".join(x for x in (about, elig, "\n".join(sec.get("Selection criteria", []))) if x)
    external = bool(re.search(r"External scholarship", page_text, re.I))
    link = None
    for a in main.select("a[href]"):
        href = a["href"].strip()
        if href.startswith("http") and "etsmtl.ca" not in href and not href.startswith("mailto"):
            link = href.replace(" ", "%20")
            break
    emails = sorted(set(e.lower() for e in EMAIL.findall(page_text)))
    r = record(
        SOURCE, url[len(BASE):], name=name, url=url, apply_url=link or url, source_url=url,
        sponsor=name if external else INSTITUTION, provider_type="other" if external else "university", institution=INSTITUTION,
        provider_country="CA", host_countries=["CA"], levels=levels, fields=["engineering"], domestic_only=dom, intl_eligible=intl,
        category="tuition_discount" if re.search(r"\bexemptions?\b", name, re.I) else category_of(name),
        application_mode="automatic" if re.search(r"no application required", page_text, re.I) else ("external" if external else "via_university"),
        amount_min=lo, amount_max=hi,
        currency=cur_ if (lo or hi) else None, amount_note=amount[:300] or None, deadline=deadline, requirements=requirements_in(text) or None,
        contact_emails=emails, eligibility=text[:2000] or None, description=(about or elig)[:600] or None, language="en",
        details={k: v for k, v in {"legal_status": status or None, "study_programs": programs or None, "deadline_text": dl_text[:300] or None,
                                   "competition_closed": True if closed else None, "need_based": True if re.search(r"financial need", text, re.I) else None,
                                   "restricted_to": group_limit(name, text)}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": line if (lo or hi) else None}.items() if v},
        review_state="auto_verified",
    )
    return r, page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2.0)
    urls = sitemap_urls(f)[:limit]
    records, rejected, seen = [], [], set()
    for u in urls:
        try:
            r, text = convert(u, f.get(u, redirects=False))
        except (Blocked, HTTPError) as e:
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": [f"fetch {type(e).__name__}"]})
            continue
        except Exception as e:  # one bad page never stops the run
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": [f"parse {type(e).__name__}: {e}"]})
            continue
        if r is None:
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": ["not a scholarship page"]})
            continue
        if r["source_ref"] in seen:
            continue
        seen.add(r["source_ref"])
        bad = check(r, text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

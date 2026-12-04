"""The big, long-running awards the site already profiles (src/content/scholarships.ts: Chevening, Commonwealth,
Gates Cambridge, Rhodes, Fulbright, MEXT, GKS, Stipendium Hungaricum, Türkiye Bursları and the rest), as catalog
records. The profiles were written by hand from the official pages; here every amount, date and name in a profile is
looked for on its official page again, and the page's own words around each one become the record's evidence. A
profile whose official page can't be read, or whose facts aren't all found on it, is kept as needs_review with the
unconfirmed facts listed, never auto-verified.
Usage: python3 -I src_flagship.py      (needs node: the profiles are read with tsx)
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (REPO, Blocked, Fetcher, HTTPError, check, clean, html_text, iso, norm_for_match, on_page, parse_date, record, requirements_in,
                    write)

SOURCE = "flagship"
META = {"name": "Flagship scholarships (official pages, checked)", "url": "https://tryivyward.com/scholarships", "publisher": "each programme's official page",
        "source_type": "manual", "terms": "profiles written from the official pages; every amount, date and name confirmed on the live page"}
LEVEL = {"Master's": "master", "PhD": "phd", "Bachelor's": "bachelor"}
COVERS = {"tuition": r"tuition", "stipend": r"living allowance|stipend|monthly|allowance", "travel": r"flight|airfare|travel",
          "insurance": r"insurance|health", "housing": r"accommodation|housing", "visa": r"visa"}


def profiles():
    code = 'import { SCHOLARSHIPS } from "./src/content/scholarships"; console.log(JSON.stringify(SCHOLARSHIPS));'
    out = subprocess.run(["npx", "--yes", "tsx", "-e", code], cwd=REPO, capture_output=True, text=True, timeout=300, check=True)
    return json.loads(out.stdout.strip().splitlines()[-1])


def facts(p):
    """what in a profile can be confirmed on a page: its amounts, full dates and hour counts, as they'd be written."""
    text = " ".join([p["summary"], p["deadline"], *p["covers"], *p["eligibility"]])
    out = set()
    for m in re.finditer(r"[£$€¥₩]\s?\d[\d,.]*|\d[\d,.]*\s?(?:euros?|EUR|USD|GBP|JPY|KRW|HUF|TRY|SEK|CAD)\b|\b\d{1,2} (?:January|February|March|April|May|June|July|"
                         r"August|September|October|November|December) 20\d{2}\b|\b\d[\d,]* hours\b", text):
        out.add(m.group(0).strip())
    return sorted(out)


def find(fact, page):
    """the page's own words around a fact, or None. amounts match on their digits, whatever the spacing."""
    digits = re.sub(r"[^\d]", "", fact) if re.search(r"[£$€¥₩]|EUR|USD|GBP|euro|hours", fact) else None
    if digits and len(digits) >= 3:
        for m in re.finditer(r"\d[\d,.\s]*\d", page):
            if re.sub(r"[^\d]", "", m.group(0)) == digits:
                return clean(page[max(0, m.start() - 80): m.end() + 80])
        return None
    if on_page(fact, page):
        i = norm_for_match(page).find(norm_for_match(fact))
        return fact if i >= 0 else None
    return None


def name_on_page(p, page):
    for cand in [p["name"], re.sub(r"\b(scholarships?|programme|program|awards?)\b", "", p["name"], flags=re.I).strip()] + p["name"].split()[:1]:
        if cand and len(cand) > 3 and on_page(cand, page):
            return cand
    return None


def convert(p, page, problem):
    checked, missing = {}, []
    for fct in facts(p):
        snippet = find(fct, page) if page else None
        if snippet:
            checked[fct] = snippet
        else:
            missing.append(fct)
    name_seen = name_on_page(p, page) if page else None
    evidence = {"name": name_seen} if name_seen else {}
    for i, (fct, snip) in enumerate(sorted(checked.items())):
        evidence[f"fact_{i + 1}"] = snip
    country = iso(p["country"])
    deadline = None
    for m in re.finditer(r"\b\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d{2}\b", p["deadline"]):
        d = parse_date(m.group(0))
        if d and (not deadline or d > deadline) and m.group(0) in checked:
            deadline = d
    blob = " ".join([p["summary"], p["forWhom"], *p["eligibility"]])
    ok = bool(page) and bool(name_seen) and not missing
    notes = problem or ("; ".join(f"not found on the official page: {x}" for x in missing) if missing else None)
    return record(
        SOURCE, p["slug"],
        name=p["name"],
        url=p["url"],
        source_url=p["url"],
        sponsor=p["funder"],
        provider_type="university" if re.search(r"universit|college|stanford|oxford|cambridge", p["funder"], re.I) else
                      "foundation" if re.search(r"foundation|trust", p["funder"], re.I) else
                      "multilateral" if re.search(r"world bank|european|erasmus|commonwealth", p["funder"], re.I) else "government",
        provider_country=country,
        host_countries=[country] if country else [],
        regions=(["commonwealth"] if "commonwealth" in blob.lower() else []) + (["africa"] if re.search(r"\bafrica", blob, re.I) else []),
        levels=sorted({LEVEL[x] for x in p["levels"] if x in LEVEL}),
        fields=["any"],
        domestic_only=False,
        intl_eligible=True,
        category="scholarship" if "fellow" not in p["name"].lower() else "fellowship",
        full_funding=p["funding"] == "Fully funded",
        covers=sorted({k for c in p["covers"] for k, rx in COVERS.items() if re.search(rx, c, re.I)}),
        amount_note="; ".join(p["covers"]),
        deadline=deadline,
        deadlines=[{"date": deadline, "label": "from the profile, confirmed on the official page"}] if deadline else [],
        application_mode="direct",
        requirements=requirements_in(blob),
        description=p["summary"],
        eligibility="\n".join([p["forWhom"], *p["eligibility"]]),
        language="en",
        details={"profile": f"/scholarships/{p['slug']}", "deadline_text": p["deadline"], "how_to_apply": p.get("howToApply") or [],
                 "covers_text": p["covers"], "confirmed": sorted(checked), "unconfirmed": missing, "profile_updated": p.get("updated"),
                 "review_note": notes},
        evidence=evidence,
        review_state="auto_verified" if ok else "needs_review",
    )


def main():
    f = Fetcher(delay=1.5)
    records, rejected = [], []
    for p in profiles():
        page, problem = None, None
        try:
            page = html_text(f.get(p["url"]))
        except Blocked:
            problem = "robots.txt doesn't let us read the official page"
        except HTTPError as e:
            problem = f"the official page answered {e.status}"
        r = convert(p, page or "", problem)
        bad = check(r, page) if page else check(r)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        print(f"{p['slug']}: {r['review_state']}{' - ' + r['details']['review_note'] if r['details'].get('review_note') else ''}", flush=True)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

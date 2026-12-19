"""Cambridge Judge Business School's scholarships and loans (www.jbs.cam.ac.uk/scholarships-loans/<award>/ in the sitemap):
one page per scholarship, bursary and loan for its Masters, MBA and Executive programmes, each opening with labelled
facts (Type of funding, Programme, Provider, Value, No of awards, Application deadline) and then the overview, eligibility
and how to apply. Outside awards the page relays from national programmes that have their own source here (Chevening,
Commonwealth, Marshall, Fulbright, Prodigy Finance) are left to those sources. robots.txt has no rule for these pages.
Usage: python3 -I src_jbs.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, group_limit, money_line, nationalities_in,
                    parse_date, record, write)

SOURCE = "jbs"
BASE = "https://www.jbs.cam.ac.uk"
INSTITUTION = "Cambridge Judge Business School, University of Cambridge"
META = {"name": "Cambridge Judge Business School's scholarships and loans", "url": f"{BASE}/scholarships-loans/", "publisher": INSTITUTION,
        "source_type": "university", "country": "GB", "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://www\.jbs\.cam\.ac\.uk/scholarships-loans/[a-z0-9-]+/$")
LABELS = ["Type of funding", "Programme", "Programmes", "Provider", "Value", "No of awards", "Number of awards", "Application deadline", "Deadline"]
ELSEWHERE = re.compile(r"\b(chevening|commonwealth scholarships?|marshall scholarships?|fulbright|prodigy finance)\b", re.I)


def sitemap_urls(f):
    urls, queue, seen = set(), [f"{BASE}/sitemap.xml", f"{BASE}/sitemap_index.xml"], set()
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
    for t in s.select("script, style, noscript, nav, header, footer, form"):
        t.extract()
    h1 = s.find("h1")
    main = s.find("main") or s.body
    if not h1 or not main:
        return None, ""
    name = clean(h1.get_text(" ", strip=True))
    lines = [clean(x) for x in main.get_text("\n", strip=True).split("\n")]
    lines = [x for x in lines if x]
    start = lines.index(name) if name in lines else 0
    lines = lines[start:]
    facts, i, after = {}, 1, 1
    while i < len(lines) - 1 and i < 40:
        lab = lines[i].rstrip(":").strip()
        if lines[i].endswith(":") and lab in LABELS:
            facts[lab] = lines[i + 1]
            i += 2
            after = i  # the page's text starts after the last labelled fact
            continue
        i += 1
    if "Type of funding" not in facts:
        return None, ""
    body = "\n".join(lines[after:])
    body = re.split(r"\n(?:Read more|Student and alumni news|Explore scholar stories|See all [A-Z]+ stories|Related (?:news|content|stories)|"
                    r"Share this|Back to top)\n|\s*(?:We (?:also )?recommend you research whether organisations|While we aim to ensure accuracy)", body)[0]
    page_text = "\n".join(lines)
    kind = facts.get("Type of funding", "")
    provider = facts.get("Provider") or INSTITUTION
    value = facts.get("Value", "")
    if not re.search(r"\d", value) or ("%" in value and not re.search(r"[£$€]|\b(GBP|USD|EUR|AUD)\b", value)):
        line, lo, hi, cur = None, None, None, None  # a share of the tuition fee, or no figure
    else:
        line, lo, hi, cur = money_line(value, "GBP", dollar="USD")
        if re.search(r"\brupees?\b", value, re.I):
            cur = "INR"
    dl_text = facts.get("Application deadline") or facts.get("Deadline") or ""
    deadline = parse_date(dl_text)
    outside = bool(re.search(r"\bexternal\b", kind, re.I))
    category = "loan" if re.search(r"\bloan", f"{kind} {name}", re.I) else category_of(f"{name} {kind}")
    elig = re.split(r"\n(?:How to apply|Apply now|Contact)\n", body)[0]
    dom, intl = audience(elig, "GB")
    nats = [c for c in nationalities_in(f"{name}. {elig}", "GB") if c != "GB"]
    if nats and dom is None:
        dom, intl = False, True
    scots = bool(re.search(r"\bScottish nationals\b|\bScots\b", elig))  # a part of the UK: no country code of its own
    how = body.split("\nHow to apply\n", 1)[1] if "\nHow to apply\n" in body else ""
    ours = bool(re.search(r"cambridge judge|university of cambridge|\bCJBS\b", provider, re.I))
    if re.search(r"automatically considered|automatically be considered", body, re.I):
        mode = "automatic"
    elif outside or not ours:
        mode = "external"
    else:
        mode = "via_university"
    link = None
    for a in main.select("a[href]"):
        t = a.get_text(" ", strip=True).lower()
        href = a["href"].strip().replace(" ", "%20")
        if href.startswith("http") and re.search(r"learn more|scholarship website|apply|website", t) and "jbs.cam.ac.uk" not in href:
            link = href
            break
    emails = sorted(set(e.lower() for e in EMAIL.findall(body)))
    r = record(
        SOURCE, url[len(BASE):], name=name, url=url, apply_url=link or url, source_url=url, sponsor=provider,
        provider_type="university" if ours and not outside else "other", institution=INSTITUTION, provider_country="GB", host_countries=["GB"],
        programmes=[p.strip() for p in re.split(r",\s*", facts.get("Programme") or facts.get("Programmes") or "") if p.strip()][:20],
        levels=["master"], fields=["business_law"], nationalities=nats, domestic_only=True if scots else dom, intl_eligible=False if scots else intl,
        category=category,
        application_mode=mode, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None, deadline=deadline,
        contact_emails=emails, eligibility=elig[:2000] or None, description=elig[:600] or None, language="en",
        details={k: v for k, v in {"funding_type": kind or None, "provider": provider, "places": facts.get("No of awards") or facts.get("Number of awards"),
                                   "deadline_text": dl_text if dl_text and not deadline else None, "how_to_apply": (clean(how) or "")[:800] or None,
                                   "restricted_to": "Scottish nationals" if scots else group_limit(name, elig)}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": dl_text if deadline else None}.items() if v},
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
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": ["not an award page"]})
            continue
        if ELSEWHERE.search(r["name"]):
            continue  # left to its own source
        if r["source_ref"] in seen:
            continue
        seen.add(r["source_ref"])
        bad = check(r, text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""Imperial College London's scholarships (www.imperial.ac.uk/study/fees-and-funding/scholarships-search/<award>.php):
every award page in the site's sitemap, read from its "Scholarship overview" facts (degree level, value, number of awards,
academic year, tuition fee status, deadline, departments), its eligibility criteria and how to apply. Where an award has a
page for more than one academic year, the latest year's page is kept and the others are listed in its details.
robots.txt has no rule for these pages and sets no crawl-delay for this crawler.
Usage: python3 -I src_imperial.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, without_thresholds, write)

SOURCE = "imperial"
BASE = "https://www.imperial.ac.uk"
INSTITUTION = "Imperial College London"
META = {"name": "Imperial College London's scholarships search", "url": f"{BASE}/study/fees-and-funding/scholarships-search/",
        "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap, the latest academic year of each"}
PAGE = re.compile(r"^https://www\.imperial\.ac\.uk/study/fees-and-funding/scholarships-search/[^/]+\.php$")
LEVEL = {"undergraduate": ["bachelor"], "postgraduate taught": ["master"], "master's research": ["master"], "masters research": ["master"],
         "postgraduate doctoral": ["phd"], "postgraduate research": ["phd"], "doctoral": ["phd"], "phd": ["phd"]}


def facts(s):
    """the overview's <li><h3>Label</h3> value</li> items, the deadline's status word, and the links in it."""
    out, links, emails = {}, [], []
    for li in s.select("ul.award-key-facts__items > li"):
        h = li.find("h3")
        if not h:
            continue
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        h.extract()
        status = li.select_one("span.status")
        if status:
            out[label + " status"] = clean(status.get_text(" ", strip=True)) or ""
            status.extract()
        for a in li.find_all("a", href=True):
            href = a["href"].strip()
            if href.lower().startswith("mailto:"):
                e = href[7:].split("?")[0].strip().rstrip(".,;")
                if EMAIL.fullmatch(e):
                    emails.append(e)
            else:
                href = urllib.parse.urljoin(BASE + "/", href).replace(" ", "%20")
                if re.match(r"^https?://[^\s]+$", href):
                    links.append((clean(a.get_text(" ", strip=True)) or "", href))
        items = [clean(x.get_text(" ", strip=True)) for x in li.find_all("li")]
        out[label] = "; ".join(x for x in items if x) if items else (clean(li.get_text(" ", strip=True)) or "")
    return out, links, emails


def sections(s):
    """the page's <div class="row wysiwyg"><h2>Heading</h2> ...</div> blocks, list items ending in semicolons so a quote
    stops at the end of its item."""
    out = {}
    for box in s.select("div.row.wysiwyg"):
        h = box.find("h2")
        if not h:
            continue
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = [x.get_text(" ", strip=True) + (";" if x.name == "li" else "") for x in box.find_all(["p", "li"]) if not x.find(["p", "li"])]
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    f, links, emails = facts(main)
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    if not name or not f:
        return None, page_text
    sec = sections(main)
    elig = sec.get("eligibility criteria") or sec.get("eligibility")
    how = sec.get("application process") or sec.get("how to apply")
    extra = sec.get("additional information")
    value = f.get("value") or ""
    money = without_thresholds(value)
    line, lo, hi, cur = money_line(money, "GBP", dollar="USD") if re.search(r"[£$€]\s?\d", money) else (None, None, None, None)
    fee = f.get("tuition fee status") or ""
    if fee:
        intl = bool(re.search(r"overseas|international|\beu\b|all students", fee, re.I))
        dom = bool(re.search(r"\bhome\b", fee, re.I)) and not intl
    else:
        dom, intl = audience(" ".join(x for x in [elig, how] if x), "GB")
    levels = sorted({x for part in re.split(r",\s*|;\s*", (f.get("degree level") or "").lower()) for k, v in LEVEL.items()
                     if part.strip().replace("’", "'") == k for x in v}) or sorted(set(levels_in(name)) - {"language", "vocational"})
    raw_deadline = f.get("application deadline") or ""
    closes = parse_date(raw_deadline)
    shut = (f.get("application deadline status") or "").lower() == "closed"
    depts = f.get("available to applicants in the following departments") or ""
    fields = sorted(set(fields_in(f"{name} {depts}"))) or ["any"]
    who = (f.get("available to") or "").lower()
    stage = "entrance" if "prospective" in who and "continuing" not in who and "current" not in who else \
        "in_course" if ("continuing" in who or "current" in who) and "prospective" not in who else None
    words = " ".join(x for x in [elig, how, extra] if x)
    limit = group_limit(name, elig)
    codes = nationalities_in(f"{name}. {elig or ''}", "GB")
    automatic = bool(re.search(r"no need to apply|awarded automatically|automatically (considered|assessed)|you do not need to apply|"
                               r"no (separate )?application (is )?(required|needed)", words, re.I))
    project = levels == ["phd"] and re.search(r"stipend", value, re.I) and not re.search(r"scholar|bursar|award|grant|fellow|prize|fund", name, re.I)
    category = "studentship" if re.search(r"studentship", name, re.I) or project else category_of(name, default="") or category_of(f"{name} {value}")
    covers = ["tuition"] if re.search(r"tuition fee", value, re.I) else []
    if re.search(r"stipend|living (costs|allowance)|maintenance", value, re.I):
        covers.append("stipend")
    page_link = next((h for t, h in links if re.search(r"scholarship page|apply|application", t, re.I)), None)
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    number = f.get("number of awards")
    return record(
        SOURCE, url.rsplit("/", 1)[-1].removesuffix(".php"), name=name, url=url, apply_url=page_link or url, source_url=url, sponsor=INSTITUTION,
        provider_type="university", provider_country="GB", institution=INSTITUTION, host_countries=["GB"], levels=levels, fields=fields,
        domestic_only=dom, intl_eligible=intl, nationalities=codes, category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(value) if (lo or hi) else None,
        amount_note=value or None, deadline=closes, deadlines=[{"date": closes, "label": "Application deadline"}] if closes else [],
        status="closed" if shut else None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(words),
        description=(extra or elig or "")[:600] or None, eligibility=elig, contact_emails=sorted(set(emails)), language="en",
        details={k: v for k, v in {"key_information": f or None, "academic_year": f.get("academic year"), "number_of_awards": number,
                                   "departments": depts or None, "stage": stage, "how_to_apply": how,
                                   "restricted_to": limit}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def latest_years(records):
    """one record per award: the latest academic year's page; the other years' addresses go in its details."""
    by_name = {}
    for r in records:
        by_name.setdefault(norm_for_match(r["name"]), []).append(r)
    out = []
    for group in by_name.values():
        group.sort(key=lambda r: (r["details"].get("academic_year") or "", r["source_ref"]), reverse=True)
        top = group[0]
        if len(group) > 1:
            top["details"]["other_years"] = [{"academic_year": r["details"].get("academic_year"), "url": r["url"]} for r in group[1:]]
        out.append(top)
    return out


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
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rsplit("/", 1)[-1].removesuffix(".php")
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
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no scholarship overview)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    kept = latest_years(records)
    write(SOURCE, META, kept, rejected)
    print(f"kept {len(kept)} ({len(records) - len(kept)} earlier academic years folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

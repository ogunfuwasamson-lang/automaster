"""The University of Canterbury's scholarship pages (www.canterbury.ac.nz/study/getting-started/scholarships/...): every
page in the site's sitemap under that path. List pages (undergraduate, postgraduate, incoming first-year and doctoral
scholarships by subject; equity scholarships for Māori, Pacific and international students, women and students with
disabilities) give each award as a card with its purpose, value and closing date; prestigious and external awards
(Rhodes, Sims Empire, Fulbright) have a page each. An award on several lists is kept once. UC's full database is a
search form on another site (CommunityForce) and isn't read. robots.txt disallows only a private folder.
Usage: python3 -I src_canterbury.py
"""
import os
import re
import sys
import urllib.parse
from datetime import date

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (TODAY, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, levels_in, money_line, norm_for_match,
                    parse_date, period_in, record, requirements_in, slugify, write)

SOURCE = "canterbury"
BASE = "https://www.canterbury.ac.nz"
ROOT = "/study/getting-started/scholarships/"
INSTITUTION = "Te Whare Wānanga o Waitaha | University of Canterbury"
META = {"name": "The University of Canterbury's scholarship pages", "url": BASE + ROOT, "publisher": "University of Canterbury",
        "source_type": "university", "country": "NZ",
        "terms": "robots.txt disallows only a private folder; every scholarship page in the sitemap (the full database is a search form elsewhere)"}
SKIP = re.compile(r"recipients|faqs?$|information-for-schools|apply-for|scholaro|financial-hardship|how-to-apply")
MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
                                      "november", "december"], 1)}
GROUP_PAGE = {"scholarships-for-maori-students": "Māori students", "scholarships-for-pacific-students": "Pacific students",
              "scholarships-for-women": "women", "scholarships-for-students-with-disabilities": "students with disabilities",
              "maori-pacific": "Māori and Pacific students"}
GROUP = re.compile(r"\b(M[āa]ori(?!\s+(?:Studies|Language|Health|Development|Business|Arts?|Media|Education|Knowledge|Research)\b)|Pacific|"
                   r"Pasifika|refugees?|women|female|disabilit\w*|first in (their|the) family|iwi|low[- ]socio[- ]?economic|"
                   r"(?:son|daughter|child|children|descendant|dependant|dependent)s? of)\b", re.I)


def next_yearly(text):
    """'31 March' (every year) -> the next 31 March on or after today; a full date as itself."""
    full = parse_date(text or "")
    if full:
        return full
    m = re.search(r"\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b", text or "", re.I)
    if not m:
        return None
    for y in (TODAY.year, TODAY.year + 1):
        try:
            d = date(y, MONTHS[m.group(2).lower()], int(m.group(1)))
        except ValueError:
            return None
        if d >= TODAY:
            return d.isoformat()
    return None


def cards(main):
    """(name, {label: value}, link) for each award card: an <h3> and its labelled paragraphs ("Purpose:", "Value:")."""
    out = []
    for h in main.find_all("h3"):
        box = h.find_next_sibling()
        if not box:
            continue
        facts = {}
        for p in box.find_all("p"):
            b = p.find(["b", "strong"])
            if b and b.get_text(strip=True).endswith(":"):
                label = b.get_text(" ", strip=True).rstrip(":").strip().lower()
                b.extract()
                facts[label] = clean(p.get_text(" ", strip=True)) or ""
        if "purpose" not in facts and "value" not in facts:
            continue
        a = h.find_parent("a", href=True)
        link = urllib.parse.urljoin(BASE, a["href"].strip()) if a and not a["href"].startswith(("#", "mailto:")) else None
        if link:  # a link with a space in it, or one that isn't a web address, isn't kept
            link = link.replace(" ", "%20")
            link = link if re.match(r"^https?://\S+$", link) else None
        out.append((clean(re.sub(r"\s+", " ", h.get_text(" ", strip=True))), facts, link))
    return out


def single(main, name):
    """a page about one award: its sections (BACKGROUND, VALUE, ELIGIBILITY, CLOSING DATE...) as {label: text}."""
    facts = {}
    for h in main.find_all(["h2", "h3", "h4"]):
        label = (clean(h.get_text(" ", strip=True)) or "").lower()
        if not label or len(label) > 40:
            continue
        bits = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3", "h4"):
                break
            bits.append(sib.get_text(" ", strip=True))
        facts[label] = clean(" ".join(bits)) or ""
    return facts


def build(url, name, facts, link, context):
    purpose = facts.get("purpose") or facts.get("background") or facts.get("description") or ""
    value = facts.get("value") or ""
    close = facts.get("closing date") or facts.get("closing dates") or facts.get("applications close") or ""
    elig = facts.get("eligibility") or ""
    words = " ".join(x for x in [purpose, elig, value] if x)
    first_value = re.split(r"(?<=[.;])\s", value, maxsplit=1)[0] if value else ""
    line, lo, hi, cur = money_line(first_value, "NZD", dollar="NZD") if re.search(r"\$\s?\d", first_value) else (None, None, None, None)
    closes = next_yearly(close)
    dom, intl = audience(words, "NZ")
    if context.get("international") or re.search(r"\binternational students?\b|full[- ]fee[- ]paying", f"{name} {purpose}", re.I):
        dom, intl = False, True
    levels = sorted(set(levels_in(f"{purpose} {elig}")) - {"language", "vocational", "school"}) or context.get("levels") or []
    # the award's own words, not the list it's on: an equity page also lists awards its group can apply for among others
    group = next((clean(x) for x in re.split(r"(?<=[.;])\s+", purpose)
                  if GROUP.search(x) and not re.search(r"prefer|priority|encouraged", x, re.I)), None)
    external = bool(link and not urllib.parse.urlsplit(link).netloc.endswith("canterbury.ac.nz"))
    sponsor = "Universities New Zealand" if re.search(r"universities ?nz scholarship", words, re.I) else INSTITUTION
    evidence = {k: v for k, v in {"name": name, "amount": first_value if (lo or hi) else None,
                                  "deadline": re.sub(r"\s*-\s*$", "", close.split(" -")[0]).strip() if closes else None}.items() if v}
    return record(
        SOURCE, f"/{slugify(name, 80)}", name=name, url=url, apply_url=link or url, source_url=url, sponsor=sponsor,
        provider_type="university" if sponsor == INSTITUTION else "other", provider_country="NZ", institution="University of Canterbury",
        host_countries=["NZ"], levels=levels, fields=sorted(set(fields_in(f"{name} {purpose} {context.get('subject', '')}"))) or ["any"],
        domestic_only=dom, intl_eligible=intl, category=category_of(name), amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(first_value) if (lo or hi) else None, amount_note=value[:300] or None, deadline=closes,
        deadlines=[{"date": closes, "label": "Closing date"}] if closes else [], application_mode="direct",
        requirements=requirements_in(words), description=purpose[:600] or None, eligibility=(elig or purpose)[:2000] or None, language="en",
        details={k: v for k, v in {"closing_date": close or None, "lists": [context.get("page")], "subject_page": context.get("subject") or None,
                                   "listed_for": [context["group"]] if context.get("group") else None,
                                   "external_page": link if external else None, "restricted_to": group[:300] if group else None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )


def context_for(url, title):
    path = url[len(BASE + ROOT):]
    section, _, leaf = path.partition("/")
    levels = {"undergraduate-scholarships": ["bachelor"], "incoming-first-year-scholarships": ["bachelor"], "postgraduate-scholarships": ["master", "phd"],
              "doctoral-scholarships": ["phd"]}.get(section, [])
    return {"page": url, "levels": levels, "international": "international" in leaf, "group": GROUP_PAGE.get(leaf),
            "subject": re.sub(r"-|undergraduate|postgraduate|scholarships", " ", leaf).strip() if section.endswith("-scholarships") else ""}


def main():
    f = Fetcher(delay=1.5)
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
            urls |= {u for u in locs if u.startswith(BASE + ROOT) and len(u) > len(BASE + ROOT) and not SKIP.search(u.rstrip("/").rsplit("/", 1)[-1])}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} scholarship pages", flush=True)
    records, rejected, by_name = [], [], {}
    for url in urls:
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": url[len(BASE):], "name": None, "problems": [str(e)]})
            continue
        s = BeautifulSoup(html, "lxml")
        main = s.select_one("main") or s.body or s
        for t in main(["script", "style", "noscript"]):
            t.decompose()
        text = clean(main.get_text(" ", strip=True)) or ""
        h1 = main.find("h1")
        title = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else ""
        context = context_for(url, title)
        found = cards(main)
        if not found and "/prestigious-scholarships/" in url or not found and "/external-scholarships/" in url:
            found = [(title, single(main, title), None)] if title else []
        for name, facts, link in found:
            k = re.sub(r"[^a-z0-9]+", "", (name or "").lower())
            if k in by_name:  # on another list too: one record, open to international students if an international list has it
                r = by_name[k]
                r["details"].setdefault("lists", []).append(url)
                if context["international"] and r.get("intl_eligible") is not True:
                    r["intl_eligible"], r["domestic_only"] = True, False
                if context["group"]:
                    r["details"].setdefault("listed_for", []).append(context["group"])
                continue
            try:
                r = build(url, name, facts, link, context)
            except Exception as e:  # one card that can't be read is left out, not the end of the run
                rejected.append({"source_ref": f"/{slugify(name or '', 80)}", "name": name, "problems": [f"unreadable: {e}"[:200]]})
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

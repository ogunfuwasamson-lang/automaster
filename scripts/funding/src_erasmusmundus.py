"""Erasmus Mundus Joint Masters (EACEA's catalogue, eacea.ec.europa.eu): every master's programme in the catalogue,
each of which offers EU-funded scholarships to students from anywhere in the world. The catalogue gives the name,
acronym and website; each programme's own website (read once, robots.txt obeyed) gives the next application deadline
and a contact address when it states them, with its own words kept as evidence. The catalogue's robots.txt disallows
/search/ and system folders only; its pages (?page=N) are allowed.
Usage: python3 -I src_erasmusmundus.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, check, clean, fields_in, html_text, parse_date, record, write)

SOURCE = "erasmusmundus"
CATALOGUE = "https://www.eacea.ec.europa.eu/scholarships/erasmus-mundus-catalogue_en"
META = {"name": "Erasmus Mundus Catalogue (EACEA)", "url": CATALOGUE, "publisher": "European Education and Culture Executive Agency (European Commission)",
        "source_type": "database", "country": None, "terms": "robots.txt disallows /search/ and system folders; catalogue pages allowed; programme sites read once each"}
DATE = r"\d{1,2}(?:st|nd|rd|th)?\.?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d{2}|" \
       r"(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d{2}"


def catalogue(f):
    items, texts = [], {}
    for n in range(0, 40):
        url = CATALOGUE if n == 0 else f"{CATALOGUE}?page={n}"
        s = BeautifulSoup(f.get(url), "lxml")
        texts[url] = clean(s.get_text(" ", strip=True)) or ""
        found = 0
        for b in s.select(".ecl-content-block"):
            a = b.select_one(".ecl-content-block__title a[href]")
            if not a:
                continue
            desc = clean(b.select_one(".ecl-content-block__description").get_text(" ", strip=True)) if b.select_one(".ecl-content-block__description") else ""
            m = re.match(r"^(.+?)\s*-\s*Project overview", desc or "")
            project = next((x["href"] for x in b.select(".ecl-content-block__description a[href]")), None)
            items.append({"label": clean(a.get_text(" ", strip=True)), "acronym": clean(m.group(1)) if m else None, "website": a["href"].strip(),
                          "project": project, "page": url})
            found += 1
        if not found or not s.select_one(f'a[href="?page={n + 1}"]'):
            break
    return items, texts


def next_deadline(text):
    """the soonest future full date stated next to an application deadline, with the words around it."""
    best = None
    for m in re.finditer(DATE, text or ""):
        around = text[max(0, m.start() - 160): m.end() + 40]
        if not re.search(r"deadline|apply|application|call (for|closes)|submission", around, re.I):
            continue
        d = parse_date(m.group(0))
        if d and d >= TODAY.isoformat() and (best is None or d < best[0]):
            best = (d, clean(text[max(0, m.start() - 90): m.end() + 10]))
    return best


def convert(it, site_text, problem):
    acr = it["acronym"]
    name = f"{it['label']}{f' ({acr})' if acr and acr.lower() not in it['label'].lower() else ''}: Erasmus Mundus Joint Master scholarship"
    dl = next_deadline(site_text) if site_text else None
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(site_text or "") if not re.search(r"\.(png|jpe?g|gif|svg)$", e, re.I)})[:3]
    evidence = {"name": it["label"]}
    if dl:
        evidence["deadline"] = dl[1]
    ref = (acr or it["label"]).lower()
    return record(
        SOURCE, re.sub(r"[^a-z0-9]+", "-", ref).strip("-"),
        name=name,
        url=it["website"],
        apply_url=it["website"],
        source_url=it["page"],
        sponsor="European Union (Erasmus+), with the programme's university consortium",
        provider_type="multilateral",
        host_countries=[],
        levels=["master"],
        fields=fields_in(it["label"]),
        nationalities=[],
        domestic_only=False,
        intl_eligible=True,
        category="scholarship",
        deadline=dl[0] if dl else None,
        deadlines=[{"date": dl[0], "label": dl[1]}] if dl else [],
        application_mode="direct",
        description=f"{it['label']} is an Erasmus Mundus Joint Master, taught by several universities in different countries. "
                    "The EU funds scholarships for its best applicants from any country; the programme's own website gives the terms and dates.",
        contact_emails=emails,
        language="en",
        details={"acronym": acr, "website": it["website"], "project_page": it["project"], "hosts": "several countries (the consortium's universities)",
                 "website_read": site_text is not None, "website_problem": problem},
        evidence=evidence,
        review_state="auto_verified",
    )


def main():
    f = Fetcher(delay=1.5, timeout=25)
    items, texts = catalogue(f)
    records, rejected = [], []
    for i, it in enumerate(items, 1):
        site, problem = None, None
        try:
            site = html_text(f.get(it["website"]))
        except Blocked:
            problem = "robots.txt"
        except HTTPError as e:
            problem = f"answered {e.status}"
        except Exception as e:  # a programme site that can't be reached is no reason to drop the programme
            problem = type(e).__name__
        r = convert(it, site, problem)
        bad = check(r, f"{texts[it['page']]}\n{site or ''}")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 25 == 0:
            print(f"{i}/{len(items)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"catalogue {len(items)} programmes, fetched {f.fetched}")


if __name__ == "__main__":
    main()

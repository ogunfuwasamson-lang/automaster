"""Erasmus Mundus Joint Masters (EACEA's catalogue, eacea.ec.europa.eu): every master's programme in the catalogue,
each of which offers EU-funded scholarships to students from anywhere in the world. The catalogue gives the name,
acronym and website; each programme's own website (its front page and up to five of its pages about applying and
scholarships, read once, robots.txt obeyed) gives the next application deadline, what the scholarship pays and a contact
address when it states them, with its own words kept as evidence. EACEA says "some do not" offer scholarships any more
("they may be reaching the end of their funding period"), so a programme counts as fully funded only when its own site
says so. The catalogue's robots.txt disallows /search/ and system folders only; its pages (?page=N) are allowed.
Usage: python3 -I src_erasmusmundus.py
"""
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.parse import urljoin, urlparse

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


ABOUT = r"scholarship|fund(ing|ed)|apply|application|admission|deadline|how-to|tuition|fees"
CLOSES = r"deadline|clos(es|ing|e on)|apply (by|before|until)|until|no later than|submi(t|ssion)|applications? (period|window|open|are)"
APPLYING = r"appl(y|ic)|deadline|submi|call|intake|candidat"
# a date with these words beside it is about something else: people paying for themselves, an answer, a holiday, a document
NOT_IT = (r"self[- ]?(fund|pay|financ)|without (a )?scholarship|non[- ]scholarship|start of (the )?(programme|semester|classes)|semester (starts|begins)|"
          r"summer school|webinar|info(rmation)? session|interview|results?\b|notif|announce|selected candidates|accept|enrol|erasmus\+? traineeship|"
          r"conference|workshop|visa|holiday|vacation|on leave|office (is )?closed|payment|invoice|references? letters? (by|until)|UK applicants|"
          r"EU ?/ ?international|started between|service desk|preferably|academic records|official (documents|records|transcripts)|bachelor.s degree within|applied on or near")
# "opens on 15 January": the day it opens, not the day it closes
OPENS = r"(open(s|ing|ed)?|begin(s|ning)?|start(s|ing)?|available|launch(ed|es)?)\b[^.;]{0,40}$"
ENDS = r"(clos\w*|deadline|until|\bto\b|–|—|-|\bby\b|before|end(s|ing)?)\W*[^.;]{0,18}$"


def next_deadline(text):
    """the soonest future date the site gives for applying with a scholarship, with the words around it."""
    best = None
    for m in re.finditer(DATE, text or ""):
        before, after = text[max(0, m.start() - 170): m.start()], text[m.end(): m.end() + 60]
        near = before[-130:] + " " + after[:30]
        if not re.search(CLOSES, near, re.I) or not re.search(APPLYING, near, re.I):
            continue
        if re.search(NOT_IT, before[-75:] + " " + after[:45], re.I) or (re.search(OPENS, before[-60:], re.I) and not re.search(ENDS, before[-40:], re.I)):
            continue
        if re.search(r"self[- ]?(fund|pay|financ)|service desk", before[-130:], re.I):
            continue
        d = parse_date(m.group(0))
        # scholarship rounds close between October and mid-April: later dates on these sites are for paying students
        soon = (TODAY + timedelta(days=200)).isoformat()
        if d and TODAY.isoformat() <= d <= soon and not "04-15" < d[5:] < "09-15" and (best is None or d < best[0]):
            best = (d, clean(text[max(0, m.start() - 90): m.end() + 10]))
    return best


def pays(text):
    """the site's own words for a full Erasmus Mundus scholarship: the monthly allowance, or that it covers everything."""
    for m in re.finditer(r"(?:€|EUR|euros?)\s?1[.,\s]?400|1[.,\s]?400\s?(?:€|EUR|euros?)", text or "", re.I):
        around = clean(text[max(0, m.start() - 110): m.end() + 70])
        if re.search(r"month|scholarship|allowance|living", around, re.I) and not re.search(r"tuition fees? (is|are|of|amounts)", around, re.I):
            return around
    for m in re.finditer(r"(?:full|fully[- ]funded) (?:Erasmus Mundus |EMJM |EMJMD |EU[- ]funded )?scholarships?\b", text or "", re.I):
        around = clean(text[max(0, m.start() - 90): m.end() + 90])
        if not re.search(r"\b(no|not|without|no longer|isn't|aren't)\b", around, re.I):
            return around
    return None


def read_site(f, website):
    """the front page and up to five of its own pages about applying and scholarships."""
    html = f.get(website)
    texts, seen = [html_text(html)], {website.rstrip("/")}
    s = BeautifulSoup(html, "lxml")
    host = urlparse(website).netloc.replace("www.", "")
    links = []
    for a in s.select("a[href]"):
        u = urljoin(website, a["href"]).split("#")[0].rstrip("/")
        words = f"{a.get_text(' ', strip=True)} {urlparse(u).path}"
        if urlparse(u).netloc.replace("www.", "") != host or u in seen or re.search(r"\.(pdf|docx?|zip|jpe?g|png)$|/(news|tag|category|author|es|fr|de|it|pt)/", u, re.I):
            continue
        if re.search(ABOUT, words, re.I):
            seen.add(u)
            links.append((0 if re.search(r"scholarship|deadline", words, re.I) else 1 if re.search(r"apply|application|admission", words, re.I) else 2, len(u), u))
    for _, _, u in sorted(links)[:5]:
        try:
            texts.append(html_text(f.get(u)))
        except Exception:  # one page that doesn't answer: the others still count
            continue
    return "\n".join(t for t in texts if t)


def convert(it, site_text, problem):
    acr = it["acronym"]
    name = f"{it['label']}{f' ({acr})' if acr and acr.lower() not in it['label'].lower() else ''}: Erasmus Mundus Joint Master scholarship"
    dl = next_deadline(site_text) if site_text else None
    paid = pays(site_text) if site_text else None
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(site_text or "") if not re.search(r"\.(png|jpe?g|gif|svg)$", e, re.I)})[:3]
    evidence = {"name": it["label"]}
    if dl:
        evidence["deadline"] = dl[1]
    if paid:
        evidence["amount"] = paid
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
        full_funding=True if paid else None,
        amount_note="Full scholarship for the best applicants: takes part in the costs and pays a monthly allowance" if paid else None,
        covers=["stipend", "tuition"] if paid else [],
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

    def visit(it):  # each programme is its own site, so several can be read side by side and none is hurried
        try:
            return read_site(Fetcher(delay=1.5, timeout=15, tries=2), it["website"]), None
        except Blocked:
            return None, "robots.txt"
        except HTTPError as e:
            return None, f"answered {e.status}"
        except Exception as e:  # a programme site that can't be reached is no reason to drop the programme
            return None, type(e).__name__

    with ThreadPoolExecutor(12) as ex:
        sites = list(ex.map(visit, items))
    for i, (it, (site, problem)) in enumerate(zip(items, sites), 1):
        r = convert(it, site, problem)
        bad = check(r, f"{texts[it['page']]}\n{site or ''}")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 25 == 0:
            print(f"{i}/{len(items)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"catalogue {len(items)} programmes, fetched {f.fetched}")


if __name__ == "__main__":
    main()

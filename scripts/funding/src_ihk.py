"""Apprenticeships in Germany (Ausbildung) from the IHK apprenticeship market (meine-ausbildung-in-deutschland.de, the
chambers of industry and commerce; its listings are served by ihk-azubi-stellenmarkt.indexinternet.de): every offer on
its public list pages (title and occupation, employer and website, town and state), read page by page. Germany's job
agency (BA Jobsuche) was not used; this is the chambers' own board. Neither host has a robots.txt (404).

Only the list pages are read. Each offer's link goes through the board's click counter (klick_zaehler.cfm), which is
kept as the record's address for students to open but is never fetched here, so no employer's statistics are touched.
Offers are in German and need German for the job and the training; foreigners apply with a training visa.
Usage: python3 -I src_ihk.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, check, clean, record, write

SOURCE = "ihk"
BOARD = "https://ihk-azubi-stellenmarkt.indexinternet.de"
META = {"name": "IHK apprenticeship market (Ausbildung in Germany)", "url": "https://meine-ausbildung-in-deutschland.de/",
        "publisher": "IHK (German chambers of industry and commerce)", "source_type": "database", "country": "DE",
        "terms": "no robots.txt on either host (404); public list pages only; the click-counter links are never fetched"}
STATES = ["Baden-Württemberg", "Bayern", "Berlin", "Brandenburg", "Bremen", "Hamburg", "Hessen", "Mecklenburg-Vorpommern", "Niedersachsen",
          "Nordrhein-Westfalen", "Rheinland-Pfalz", "Saarland", "Sachsen-Anhalt", "Sachsen", "Schleswig-Holstein", "Thüringen"]


def parse(html, page_url):
    s = BeautifulSoup(html, "lxml")
    text = clean(s.get_text(" ", strip=True)) or ""
    out = []
    for job in s.select("section.job"):
        a = job.select_one("h3.job_title a[href]")
        if not a:
            continue
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(a["href"]).query)
        ad = (q.get("anzeige") or [None])[0]
        if not ad:
            continue
        title = clean(a.get_text(" ", strip=True))
        occ = re.search(r"\{([^}]+)\}", title or "")
        firm_a = job.select_one("p.firma a[href]")
        firm = clean((job.select_one("p.firma") or job).get_text(" ", strip=True)) if job.select_one("p.firma") else None
        region = clean(job.select_one("p.job-region").get_text(" ", strip=True)) if job.select_one("p.job-region") else None
        m = re.match(r"^(\d{5})\s+(.+?)(?:\s+(" + "|".join(map(re.escape, STATES)) + r"))?$", region or "")
        year = re.search(r"\b(20\d{2})\b", title or "")
        out.append({"ad": ad, "title": title, "occupation": clean(occ.group(1)) if occ else None, "firm": firm,
                    "firm_site": firm_a["href"] if firm_a and firm_a["href"].startswith("http") else None, "region": region,
                    "postcode": m.group(1) if m else None, "city": clean(m.group(2)) if m else region, "state": m.group(3) if m else None,
                    "year": year.group(1) if year else None, "link": a["href"]})
    return out, text


def to_record(o, page_url):
    name = re.sub(r"\s*\{[^}]+\}\s*$", "", o["title"] or "").strip() or o["title"]
    dual = bool(re.search(r"\bdual(es|er)? studi|\bstudium\b", o["title"] or "", re.I))  # a degree with an employer paying a salary
    return record(
        SOURCE, o["ad"],
        name=name,
        url=o["link"],
        apply_url=o["link"],
        source_url=page_url,
        sponsor=o["firm"],
        provider_type="employer",
        provider_country="DE",
        host_countries=["DE"],
        programmes=[o["occupation"]] if o["occupation"] else [],
        levels=["bachelor"] if dual else ["vocational"],
        fields=[],
        domestic_only=None,
        intl_eligible=None,
        category="work_study" if dual else "apprenticeship",
        application_mode="via_employer",
        description=(f"A dual study programme (a degree with paid work) with {o['firm'] or 'an employer'} in {o['city'] or 'Germany'}. "
                     "Studies and work are in German; applicants from abroad need a study visa.") if dual else f"Paid vocational training (Ausbildung) as {o['occupation'] or name} with {o['firm'] or 'an employer'} in {o['city'] or 'Germany'}"
                    f"{', starting ' + o['year'] if o['year'] else ''}. Training is in German; applicants from abroad need a training visa.",
        requirements={"language": "German"},
        language="de",
        details={"employer_site": o["firm_site"], "postcode": o["postcode"], "city": o["city"], "state": o["state"], "start_year": o["year"],
                 "board": "IHK apprenticeship market", "how_to_apply": "through the employer, from the offer's page"},
        evidence={k: v for k, v in {"name": o["title"], "provider": o["firm"], "location": o["region"]}.items() if v},
        review_state="auto_verified",
    )


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    first = f.get(f"{BOARD}/index.php?page=1")
    pages = max([int(x) for x in re.findall(r"index\.php\?page=(\d+)", first)] or [1])
    pages = min(pages, limit) if limit else pages
    records, rejected, seen = {}, [], set()

    def save():
        write(SOURCE, META, list(records.values()), rejected[:500])

    for n in range(1, pages + 1):
        url = f"{BOARD}/index.php?page={n}"
        try:
            html = first if n == 1 else f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": url, "name": None, "problems": [str(e)]})
            continue
        items, text = parse(html, url)
        for o in items:
            if o["ad"] in seen:  # the list moves while it's read: an offer seen on an earlier page is kept once
                continue
            seen.add(o["ad"])
            r = to_record(o, url)
            bad = check(r, text)
            if bad:
                rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
            else:
                records[r["source_ref"]] = r
        if n % 500 == 0:
            save()
            print(f"page {n}/{pages}: {len(records)} offers", flush=True)
    save()
    print(f"pages {pages}, offers {len(records)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

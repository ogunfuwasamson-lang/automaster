"""Stipendium Hungaricum (the Hungarian Government's scholarship, stipendiumhungaricum.hu): one record per sending
partner (a country, or a group such as the Pacific Alliance), from each partner's page: the sending authority and its
official website, and the study options it nominates for, by level and field. Named officials' personal addresses are
left out. robots.txt disallows only /wp-admin/.
Usage: python3 -I src_stipendiumhungaricum.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (COUNTRIES, Blocked, Fetcher, HTTPError, check, clean, fields_in, iso, norm_for_match, parse_date, record, write)

SOURCE = "stipendiumhungaricum"
BASE = "https://stipendiumhungaricum.hu"
META = {"name": "Stipendium Hungaricum, by sending partner", "url": f"{BASE}/partners/", "publisher": "Tempus Public Foundation (Hungarian Government)",
        "source_type": "database", "country": "HU", "terms": "robots.txt disallows /wp-admin/ only; the partners' own pages"}
LEVELS = {"bachelor": "bachelor", "master": "master", "one-tier master": "master", "doctoral": "phd", "phd": "phd", "non-degree": "language"}
PERSONAL = re.compile(r"@(gmail|yahoo|hotmail|outlook|live|aol|icloud|mail)\.", re.I)
DATE = r"\d{1,2}(?:st|nd|rd|th)? (?:January|February|March|April|May|June|July|August|September|October|November|December),? 20\d{2}"


def members(text):
    t = " " + norm_for_match(text) + " "
    return sorted({code for code, c in COUNTRIES.items() if any(len(norm_for_match(n)) > 3 and f" {norm_for_match(n)} " in t for n in c["names"])})


def main():
    f = Fetcher(delay=1.5)
    s = BeautifulSoup(f.get(f"{BASE}/partners/"), "lxml")
    partners = []
    for a in s.select('a[href^="?partner="]'):
        label = clean(a.get_text(" ", strip=True))
        group = a.find_next_sibling(string=True)
        partners.append((a["href"].split("=", 1)[1], label))
    partners = list(dict.fromkeys(partners))
    records, rejected = [], []
    for slug, label in partners:
        url = f"{BASE}/partners/?partner={slug}"
        try:
            page = BeautifulSoup(f.get(url), "lxml")
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": slug, "name": label, "problems": [str(e)]})
            continue
        main = page.select_one("main") or page
        text = clean(main.get_text(" | ", strip=True)) or ""
        # the partner's own block: after the list of partners, from its name to the end of its details
        i = text.rfind(f"| {label} |")
        block = text[i + 3:] if i >= 0 else ""
        if "Study Options" not in block and "Authority" not in block:
            continue
        authority = clean(block.split("|")[1]) if block.count("|") > 1 else None
        site = re.search(r"Website: \| (https?://\S+)", block)
        options = re.findall(r"Full degree ([a-z -]+?) studies: ([^|]+)|Non-degree ([^|:]+): ([^|]+)", block, re.I)
        levels = sorted({v for lvl, *_ in options for k, v in LEVELS.items() if lvl and k in lvl.lower()} | ({"language"} if any(o[2] for o in options) else set()))
        fields = sorted({x for o in options for x in fields_in(o[1] or o[3])})
        code = iso(label)
        nats = [code] if code else members(re.search(r"member states: ([^|]+)", text[text.find(label):text.find(label) + 400]).group(1)) \
            if re.search(r"member states: ([^|]+)", text[text.find(label):text.find(label) + 400] if text.find(label) >= 0 else "") else ([code] if code else [])
        dl = None
        for m in re.finditer(DATE, block):
            around = block[max(0, m.start() - 120): m.end()]
            if re.search(r"deadline|until|clos", around, re.I):
                dl = (parse_date(m.group(0).replace(",", "")), clean(around))
        emails = [e for e in re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", block) if not PERSONAL.search(e)]
        r = record(
            SOURCE, slug,
            name=f"Stipendium Hungaricum: applicants from {label}",
            url=url, apply_url="https://apply.stipendiumhungaricum.hu/", source_url=url,
            sponsor="Government of Hungary (Tempus Public Foundation), with the sending partner" + (f": {authority}" if authority else ""),
            provider_type="government", provider_country="HU", host_countries=["HU"],
            levels=levels or ["bachelor", "master", "phd"], fields=fields or ["any"], nationalities=nats,
            domestic_only=False, intl_eligible=True, category="scholarship", full_funding=True,
            deadline=dl[0] if dl else None, deadlines=[{"date": dl[0], "label": dl[1]}] if dl and dl[0] else [],
            application_mode="nomination",
            description=f"The Hungarian Government's scholarship for applicants from {label}: apply online to Hungarian universities, and the sending partner "
                        f"({authority or 'the national authority'}) nominates candidates. It covers tuition, a monthly stipend, housing and health insurance.",
            contact_emails=emails[:2], language="en",
            details={"sending_authority": authority, "authority_website": site.group(1) if site else None,
                     "study_options": [" ".join(x for x in o if x)[:300] for o in options][:12]},
            evidence={k: v for k, v in {"name": label, "authority": authority, "deadline": dl[1] if dl else None}.items() if v},
            review_state="auto_verified" if nats else "needs_review",
        )
        bad = check(r, text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"partners {len(partners)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

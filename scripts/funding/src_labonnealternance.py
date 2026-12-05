"""Apprenticeships (alternance) in France from La bonne alternance (labonnealternance.apprentissage.beta.gouv.fr, the
French government's apprenticeship service): every offer in its own offers sitemap, read from the structured data each
offer page carries (title, description, employer, address, posting and closing dates). robots.txt disallows the search
pages, which are never read; the offer pages and the sitemap are allowed.
Usage: python3 -I src_labonnealternance.py [max_pages]
"""
import json
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, check, clean, levels_in, record, write

SOURCE = "labonnealternance"
BASE = "https://labonnealternance.apprentissage.beta.gouv.fr"
META = {"name": "La bonne alternance (apprenticeships in France)", "url": BASE, "publisher": "French government (Ministère du Travail / beta.gouv.fr)",
        "source_type": "database", "country": "FR", "terms": "robots.txt disallows the search pages (never read); offer pages listed in its own sitemap"}


def posting(html):
    s = BeautifulSoup(html, "lxml")
    for tag in s.select('script[type="application/ld+json"]'):
        try:
            data = json.loads(tag.get_text())
        except ValueError:
            continue
        for d in data if isinstance(data, list) else [data]:
            if isinstance(d, dict) and d.get("@type") == "JobPosting":
                return d, tag.get_text()
    return None, ""


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=1.5)
    urls = re.findall(r"<loc>([^<]+)</loc>", f.get(f"{BASE}/sitemap-offers.xml"))
    urls = urls[:limit] if limit else urls
    records, rejected = [], []
    for i, url in enumerate(urls, 1):
        try:
            d, raw = posting(f.get(url))
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": url, "name": None, "problems": [str(e)]})
            continue
        if not d:
            rejected.append({"source_ref": url, "name": None, "problems": ["no job posting data on the page"]})
            continue
        title = clean(d.get("title"))
        org = clean((d.get("hiringOrganization") or {}).get("name"))
        addr = ((d.get("jobLocation") or {}).get("address") or {}) if isinstance(d.get("jobLocation"), dict) else {}
        until = (d.get("validThrough") or "")[:10] or None
        posted = (d.get("datePosted") or "")[:10] or None
        desc = clean(d.get("description"))
        said = set(levels_in(f"{title} {desc or ''}")) & {"bachelor", "master", "phd"}
        ref = (d.get("identifier") or {}).get("value") or url.rstrip("/").split("/")[-2]
        r = record(
            SOURCE, ref,
            name=f"{title} (alternance)" if title else None,
            url=url, apply_url=url, source_url=url,
            sponsor=org, provider_type="employer", provider_country="FR", host_countries=["FR"],
            levels=sorted(said) or ["vocational"], fields=[], domestic_only=None, intl_eligible=None,
            category="apprenticeship", application_mode="via_employer",
            deadline=until if until and re.fullmatch(r"20\d{2}-\d{2}-\d{2}", until) else None,
            description=desc, requirements={"language": "French"}, language="fr",
            details={"employer": org, "city": addr.get("addressLocality"), "postcode": addr.get("postalCode"), "address": addr.get("streetAddress"),
                     "posted": posted, "valid_through": until, "contract": "apprentissage ou professionnalisation (alternance)"},
            evidence={k: v for k, v in {"name": title, "provider": org, "deadline": d.get("validThrough")}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, raw)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if i % 250 == 0:
            print(f"{i}/{len(urls)}", flush=True)
    write(SOURCE, META, records, rejected)
    print(f"offers {len(urls)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

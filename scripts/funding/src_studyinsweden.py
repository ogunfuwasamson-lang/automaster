"""Scholarships for studying in Sweden (Study in Sweden, the Swedish Institute's official portal, studyinsweden.se): every
scholarship in the data its scholarships page carries (Swedish Institute, university and other scholarships), with its
official link and the countries it's for. robots.txt disallows only the CMS admin.
Usage: python3 -I src_studyinsweden.py
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import COUNTRIES, Fetcher, category_of, check, clean, record, write

SOURCE = "studyinsweden"
PAGE = "https://studyinsweden.se/scholarships/"
META = {"name": "Study in Sweden scholarships", "url": PAGE, "publisher": "Swedish Institute (Study in Sweden)", "source_type": "database", "country": "SE",
        "terms": "robots.txt disallows the CMS admin only; the data the scholarships page carries"}


def main():
    f = Fetcher(delay=1.5)
    html = f.get(PAGE)
    data = json.loads(re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S).group(1))
    items = data["props"]["pageProps"]["scholarships"]
    blob = json.dumps(items, ensure_ascii=False)
    records, rejected = [], []
    for x in items:
        acf = x.get("acf") or {}
        name = clean(acf.get("name") or (x.get("title") or {}).get("rendered"))
        link = (acf.get("link") or {}).get("url") or x.get("link")
        uni = acf.get("university") if isinstance(acf.get("university"), dict) else None
        uni_name = clean((uni or {}).get("post_title") or ((uni or {}).get("title") or {}).get("rendered") if isinstance((uni or {}).get("title"), dict) else (uni or {}).get("post_title"))
        kind = ((acf.get("scholarship_type") or {}).get("name") or "") if isinstance(acf.get("scholarship_type"), dict) else ""
        codes = sorted({(rg.get("slug") or "").upper() for rg in acf.get("regions") or [] if isinstance(rg, dict) and (rg.get("slug") or "").upper() in COUNTRIES})
        r = record(
            SOURCE, x.get("slug") or str(x.get("id")),
            name=name, url=link if (link or "").startswith("http") else PAGE, apply_url=link if (link or "").startswith("http") else None, source_url=PAGE,
            sponsor=uni_name or ("Swedish Institute" if "swedish institute" in kind.lower() else None),
            provider_type="university" if uni_name else ("government" if "swedish institute" in kind.lower() else "other"),
            institution=uni_name, provider_country="SE", host_countries=["SE"],
            levels=["master"], fields=["any"], nationalities=codes if len(codes) < 200 else [],
            domestic_only=False, intl_eligible=True, category=category_of(name),
            application_mode="direct", description=f"{name}: a {kind.lower() or 'scholarship'} for studying in Sweden, listed on Study in Sweden.",
            language="en", details={"scholarship_type": kind or None, "countries_listed": len(codes)},
            evidence={"name": name},
            review_state="auto_verified",
        )
        bad = check(r, blob)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

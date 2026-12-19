"""London Business School's Search for funding: one page per scholarship, fellowship and loan for its Masters, MBA and
Executive programmes (www.london.edu/masters-degrees/financial-aid/search-for-funding/<award> in the sitemap). The page is
built from data it carries itself (Next.js page data, in the "flatted" form: one array whose objects point at other entries
by index): the provider and whether it is LBS or an outside body, the value (a number in pounds and the text shown, such
as "£20,000" or "Up to 30% of tuition fees"), who it is open to (and the number of awards), the programmes, the type of
funding, the nationalities and residency it is limited to, and how to apply. robots.txt asks for 1 second between requests.
Usage: python3 -I src_lbs.py [max_pages]
"""
import json
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (Blocked, Fetcher, HTTPError, audience, category_of, check, clean, group_limit, iso, money_line, nationalities_in, record,
                    write)

SOURCE = "lbs"
BASE = "https://www.london.edu"
INSTITUTION = "London Business School"
LIST = f"{BASE}/masters-degrees/financial-aid/search-for-funding"
META = {"name": "London Business School's Search for funding", "url": LIST, "publisher": INSTITUTION, "source_type": "university", "country": "GB",
        "terms": "robots.txt allows these pages (crawl-delay 1); every funding page in the sitemap"}
PAGE = re.compile(r"^https://www\.london\.edu/masters-degrees/financial-aid/search-for-funding/[a-z0-9-]+$")
DATA = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)
TYPES = {"scholarship": "scholarship", "fellowship": "fellowship", "loan": "loan", "bursary": "bursary", "grant": "grant", "award": "scholarship"}


def revive(arr):
    """the page data's "flatted" array back into objects: a string in an object or list is the index of another entry."""
    cache = {}

    def get(i):
        v = arr[i]
        if isinstance(v, str) or not isinstance(v, (dict, list)):
            return v
        if i in cache:
            return cache[i]
        if isinstance(v, list):
            out = []
            cache[i] = out
            out.extend(ref(x) for x in v)
            return out
        out = {}
        cache[i] = out
        for k, x in v.items():
            out[k] = ref(x)
        return out

    def ref(x):
        return get(int(x)) if isinstance(x, str) and x.isdigit() and int(x) < len(arr) else x

    return get(0)


def rich(x):
    """the text of a rich-text field ({"richText": "<p>...</p>"})."""
    html = (x or {}).get("richText") if isinstance(x, dict) else None
    return clean(BeautifulSoup(html or "", "lxml").get_text("\n", strip=True)) or ""


def sitemap_urls(f):
    urls, queue, seen = set(), [f"{BASE}/sitemap.xml"], set()
    while queue and len(seen) < 40:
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
    m = DATA.search(html)
    if not m:
        return None, ""
    root = revive(json.loads(json.loads(m.group(1))["props"]["pageProps"]["safeJson"]))
    pc = root.get("pageContent") if isinstance(root, dict) else None
    if not isinstance(pc, dict) or not (pc.get("dpoTitle") or pc.get("pageTitle")):
        return None, ""
    name = clean(pc.get("dpoTitle") or pc.get("pageTitle"))
    prov = ((pc.get("provider") or {}).get("fields") or {}) if isinstance(pc.get("provider"), dict) else {}
    provider, outside = clean(prov.get("provider")) or INSTITUTION, prov.get("providerType") == "External"
    value_text = clean(pc.get("valueText")) or ""
    open_to = rich(pc.get("openToTinyMce")) or clean(pc.get("shortOpenTo")) or ""
    how = rich(pc.get("eligibilityDescriptionTinyMce")) or clean(pc.get("eligibilityDescription")) or ""
    programmes = clean(pc.get("programmesText")) or ""
    kind = clean(pc.get("fundingType")) or ""
    nat = [((n or {}).get("fields") or {}).get("nationality") for n in (pc.get("nationality") or []) if isinstance(n, dict)]
    res = [((n or {}).get("fields") or {}).get("residency") or ((n or {}).get("fields") or {}).get("country")
           for n in (pc.get("residency") or []) if isinstance(n, dict)]
    nat, res = [clean(x) for x in nat if x], [clean(x) for x in res if x]
    codes = sorted({c for c in (iso(x) for x in nat) if c})
    s = BeautifulSoup(html, "lxml")
    main = s.find("main") or s.body or s
    page_text = "\n".join([main.get_text("\n", strip=True), name, provider, value_text, open_to, how, programmes, kind, " ".join(nat + res)])
    line, lo, hi, cur = money_line(value_text, "GBP", dollar="USD") if re.search(r"\d", value_text) and "%" not in value_text else (None, None, None, None)
    if not (lo or hi) and isinstance(pc.get("value"), (int, float)) and pc["value"] > 0 and "£" in value_text:
        lo = hi = float(pc["value"])
        cur = "GBP"
    category = TYPES.get(kind.lower()) or category_of(f"{kind} {name}")
    if category == "scholarship" and re.search(r"\bloans?\b", name, re.I):
        category = "loan"
    if codes == ["GB"]:
        dom, intl = True, False
    elif codes:
        dom, intl = False, True
    else:
        dom, intl = audience(open_to, "GB")
    nationalities = [c for c in codes if c != "GB"] or [c for c in nationalities_in(open_to, "GB") if c != "GB"]
    places = re.search(r"Number of awards:\s*([^\n]+)", open_to)
    if re.search(r"automatically considered|automatically be considered|no (separate )?application", how, re.I):
        mode = "automatic"
    elif outside or re.search(r"visit the (provider'?s? )?website", how, re.I):
        mode = "external"
    elif how:
        mode = "via_university"
    else:
        mode = None
    link = next((a["href"] for a in BeautifulSoup((pc.get("eligibilityDescriptionTinyMce") or {}).get("richText") or "", "lxml").select("a[href]")
                 if a["href"].startswith("http")), None) if isinstance(pc.get("eligibilityDescriptionTinyMce"), dict) else None
    r = record(
        SOURCE, url[len(BASE):], name=name, url=url, apply_url=link or url, source_url=url, sponsor=provider,
        provider_type="other" if outside else "university", institution=INSTITUTION, provider_country="GB", host_countries=["GB"],
        programmes=[p.strip() for p in re.split(r",\s*(?![^()]*\))", programmes) if p.strip()][:20], levels=["master"],
        fields=["business_law"], nationalities=nationalities, domestic_only=dom, intl_eligible=intl, category=category,
        application_mode=mode, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value_text or None,
        eligibility=open_to[:2000] or None, description=(clean(pc.get("shortOpenTo")) or open_to)[:600] or None, language="en",
        details={k: v for k, v in {"funding_type": kind or None, "provider_type": prov.get("providerType"), "programmes": programmes or None,
                                   "nationality": ", ".join(nat) or None, "residency": ", ".join(res) or None,
                                   "places": clean(places.group(1)) if places else None, "how_to_apply": how[:800] or None,
                                   "restricted_to": group_limit(name, re.sub(r"\s*Number of awards:[\s\S]*$", "", open_to))}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": value_text if (lo or hi) else None}.items() if v},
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
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": ["not a funding page"]})
            continue
        if r["source_ref"] in seen:
            continue
        seen.add(r["source_ref"])
        bad = check(r, text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

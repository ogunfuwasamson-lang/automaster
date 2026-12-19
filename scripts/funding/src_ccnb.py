"""The Collège communautaire du Nouveau-Brunswick's (CCNB) bourses (ccnb.ca/bourses/<bourse>/ in the sitemap), in French: one
page per scholarship it offers or relays, each giving the amount ("Montant de la bourse: 5 bourses de 700$"), the deadline
("Date limite: septembre 30, 2027") and the criteria as a list. robots.txt has no rule for these pages.
Usage: python3 -I src_ccnb.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, category_of, check, clean, french_amounts, group_limit, money_line, parse_date, record, write

SOURCE = "ccnb"
BASE = "https://ccnb.ca"
INSTITUTION = "Collège communautaire du Nouveau-Brunswick (CCNB)"
META = {"name": "CCNB's bourses", "url": f"{BASE}/bourses/", "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt has no rule for these pages; every bourse page in the sitemap"}
PAGE = re.compile(r"^https://ccnb\.ca/bourses/[a-z0-9-]+/$")
GROUP_FR = re.compile(r"\b(autochtones?|premières nations|métis(?:se)?|inuits?|femmes?|réfugié(?:e)?s?|handicap\w*|aveugles?|sourds?|"
                      r"(?:fils|fille|enfants?) d[e’']|women|indigenous|first nations|disabilit\w*)\b", re.I)
HOME = re.compile(r"citoyen(?:ne)?s? canadien(?:ne)?s?|résident(?:e)?s? permanent(?:e)?s?|canadian citizens?|permanent residents?", re.I)
ABROAD = re.compile(r"étudiant(?:e)?s? internationa(?:l|ux|le|les)|international students?", re.I)


def sitemap_urls(f):
    urls, queue, seen = set(), [f"{BASE}/sitemap.xml", f"{BASE}/sitemap_index.xml", f"{BASE}/wp-sitemap.xml"], set()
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
    for t in s.select("script, style, noscript, nav, header, footer"):
        t.extract()
    main = s.find("main") or s.body
    if not main:
        return None, ""
    lines = [clean(x) for x in main.get_text("\n", strip=True).split("\n")]
    lines = [x for x in lines if x]
    if "Montant de la bourse:" not in lines and not any(x.startswith("Montant de la bourse") for x in lines):
        return None, ""
    k = next(i for i, x in enumerate(lines) if x.startswith("Montant de la bourse"))
    name = lines[k - 1] if k > 0 and lines[k - 1] != "Bourses" else None
    if not name:
        return None, ""
    facts, i = {}, k
    while i < len(lines) - 1 and lines[i].rstrip(":") in ("Montant de la bourse", "Date limite"):
        facts[lines[i].rstrip(":")] = lines[i + 1]
        i += 2
    body = [x.lstrip("-•– ").strip() for x in lines[i:]]
    body = [x for x in body if x]
    end = next((j for j, x in enumerate(body) if re.match(r"^(Partager|Retour|Nous joindre|Abonnez|Suivez-nous)", x)), len(body))
    body = body[:end]
    text = "\n".join(body)
    page_text = "\n".join(lines)
    amount = facts.get("Montant de la bourse", "")
    line, lo, hi, cur = money_line(french_amounts(amount), "CAD", dollar="CAD") if re.search(r"\d", amount) else (None, None, None, None)
    places = re.match(r"^\s*(\d+)\s+bourses?\s+de\b", amount)
    deadline = parse_date(facts.get("Date limite", ""))
    home, abroad = bool(HOME.search(text)), bool(ABROAD.search(text))
    dom, intl = (True, False) if home and not abroad else ((False, True) if abroad and not home else (None, None))
    limit = group_limit(name, " ".join(x if x.endswith((".", ";")) else x + "." for x in body), words=GROUP_FR)
    r = record(
        SOURCE, url[len(BASE):], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        institution=INSTITUTION, provider_country="CA", host_countries=["CA"], levels=["vocational"], fields=["any"], domestic_only=dom,
        intl_eligible=intl, category=category_of(re.sub(r"apprentissage", "", name, flags=re.I)),  # "apprentissage" here is learning
        application_mode="via_university", amount_min=lo, amount_max=hi,
        currency=cur if (lo or hi) else None, amount_note=amount or None, deadline=deadline, eligibility=text[:2000] or None,
        description=text[:600] or None, language="fr",
        details={k: v for k, v in {"places": int(places.group(1)) if places else None, "deadline_text": facts.get("Date limite") or None,
                                   "restricted_to": limit}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": amount if (lo or hi) else None,
                                    "deadline": facts.get("Date limite") if deadline else None}.items() if v},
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
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": ["not a bourse page"]})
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

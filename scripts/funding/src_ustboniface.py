"""The Université de Saint-Boniface's (Winnipeg) bourses (ustboniface.ca/bourses/<bourse> in the sitemap), in French: one
page per bursary, scholarship and prize, with labelled fields (Type de bourse, Démarche nécessaire: automatic or by
application, Valeur, Type de formation: college or university level, Domaine d'études) and the award's description,
number of awards and criteria. robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_ustboniface.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, category_of, check, clean, french_amounts, group_limit, money_line, record, write

SOURCE = "ustboniface"
BASE = "https://ustboniface.ca"
INSTITUTION = "Université de Saint-Boniface"
META = {"name": "Université de Saint-Boniface's bourses", "url": f"{BASE}/bourses", "publisher": INSTITUTION, "source_type": "university",
        "country": "CA", "terms": "robots.txt has no rule for these pages; every award page in the sitemap"}
PAGE = re.compile(r"^https://ustboniface\.ca/bourses/[a-z0-9-]+$")
NEWCOMER = re.compile(r"nouvellement arrivé(?:e)?s?|nouveaux? arrivants?|nouvelles? arrivantes?", re.I)
GROUP_FR = re.compile(r"\b(autochtones?|premières nations|métis(?:se)?|inuits?|femmes?|réfugié(?:e)?s?|handicap\w*|nouvellement arrivé(?:e)?s?|"
                      r"(?:fils|fille|enfants?) d[e’'])\b", re.I)
HOME = re.compile(r"citoyen(?:ne)?s? canadien(?:ne)?s?|résident(?:e)?s? permanent(?:e)?s?|statut de résident permanent", re.I)
ABROAD = re.compile(r"étudiant(?:e)?s? internationa(?:l|ux|le|les)|étudiant(?:e)?s? étranger(?:e)?s?", re.I)
LEVELS = [("vocational", r"collégia"), ("bachelor", r"1er cycle|premier cycle|baccalauréat"), ("master", r"2e cycle|deuxième cycle|maîtrise"),
          ("phd", r"3e cycle|troisième cycle|doctorat")]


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


def criteria(text):
    """the award's terms as sentences, without its labels and without priorities ("en priorité", "de préférence") or
    the groups a need-based fund serves first, which are not limits."""
    t = re.sub(r"Nombre de bourses disponibles\s*:\s*[^\n]*", " ", text or "")
    t = re.sub(r"Critères d.admissibilité\s*:", " ", t)
    t = re.sub(r"\s*\n\s*", " ", t)
    keep = []
    for x in re.split(r"(?<=[.;])\s+", t):
        if not x or re.search(r"priorit|préférence|catégories", x, re.I):
            continue
        if HOME.search(x) and not NEWCOMER.search(x):  # a citizenship or residence condition (domestic_only), not a group
            continue
        keep.append(x)
    return " ".join(keep)


def field(s, name):
    return [clean(x.get_text(" ", strip=True)) for x in s.select(f".field--name-{name} .field__item, .field--name-{name}.field__item")
            if clean(x.get_text(" ", strip=True))]


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    h1 = s.select_one("h1 .field--name-title") or s.find("h1")
    body_el = s.select_one(".field--name-body")
    if not h1 or not (s.select_one(".field--name-field-amount") or s.select_one(".field--name-field-categories")):
        return None, ""
    name = clean(h1.get_text(" ", strip=True))
    kinds = field(s, "field-categories")
    action = " ".join(field(s, "field-necessary-action"))
    value = clean((s.select_one(".field--name-field-amount") or BeautifulSoup("", "lxml")).get_text(" ", strip=True)) or ""
    edu = field(s, "field-type-of-education")
    domains = ""
    for b in s.select("div.body-base-bold"):
        if "Domaine" in b.get_text():
            domains = clean(b.parent.get_text(" ", strip=True).replace(b.get_text(" ", strip=True), "", 1)) or ""
    text = clean(body_el.get_text("\n", strip=True)) if body_el else ""
    text = text or ""
    page_text = "\n".join([name, " ".join(kinds), action, value, " ".join(edu), domains, text])
    line, lo, hi, cur = money_line(french_amounts(value), "CAD", dollar="CAD") if re.search(r"\d", value) else (None, None, None, None)
    kind = " ".join(kinds)
    if re.search(r"\bprêts?\b", f"{kind} {name}", re.I):
        category = "loan"
    elif re.search(r"besoin financier|aide financière", kind, re.I):
        category = "bursary"
    else:
        category = category_of(re.sub(r"apprentissage", "", name, flags=re.I))  # "apprentissage" here is learning
    levels = [k for k, rx in LEVELS if re.search(rx, " ".join(edu) + " " + text, re.I)] or ["bachelor"]
    home, abroad = bool(HOME.search(f"{name} {text}")), bool(ABROAD.search(f"{name} {text}"))
    dom, intl = (True, False) if home and not abroad else ((False, True) if abroad and not home else (None, None))
    places = re.search(r"Nombre de bourses disponibles\s*:\s*([^\n]+)", text)
    if re.search(r"automatique", action, re.I) or re.search(r"aucune demande n.est requise", text, re.I):
        mode = "automatic"
    elif action:
        mode = "via_university"
    else:
        mode = None
    description = re.split(r"\nNombre de bourses disponibles", text)[0]
    r = record(
        SOURCE, url[len(BASE):], name=name, url=url, apply_url=url, source_url=url, sponsor=INSTITUTION, provider_type="university",
        institution=INSTITUTION, provider_country="CA", host_countries=["CA"], levels=levels, fields=["any"], domestic_only=dom, intl_eligible=intl,
        category=category, application_mode=mode, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_note=value or None,
        eligibility=text[:2000] or None, description=description[:600] or None, language="fr",
        details={k: v for k, v in {"award_type": kind or None, "application": action or None, "education": ", ".join(edu) or None,
                                   "fields_of_study": domains or None, "places": clean(places.group(1)) if places else None,
                                   "restricted_to": group_limit(name, criteria(text), words=GROUP_FR)}.items() if v},
        evidence={k: v for k, v in {"name": name, "amount": value if (lo or hi) else None}.items() if v},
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
            rejected.append({"source_ref": u[len(BASE):], "name": None, "problems": ["not an award page"]})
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

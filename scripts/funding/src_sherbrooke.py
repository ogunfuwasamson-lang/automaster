"""The Université de Sherbrooke's scholarship directory (www.usherbrooke.ca/admission/couts-et-aide-financiere/
bourses-et-aide-financiere/repertoire-des-bourses/details/<reference>): every award page in the site's sitemap, read from its
summary (reference, donor, deadline, value, where it can be held, levels), its objective, its criteria (Canadian
citizenship, permanent residence, a Canadian study permit), its conditions and how to apply. The pages are in French.
robots.txt has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_sherbrooke.py [max_pages]
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, check, clean, fields_in, group_limit, money_line, parse_date, period_in, record,
                    write)

SOURCE = "sherbrooke"
BASE = "https://www.usherbrooke.ca"
INSTITUTION = "Université de Sherbrooke"
META = {"name": "Université de Sherbrooke's répertoire des bourses", "url": f"{BASE}/admission/couts-et-aide-financiere/bourses-et-aide-financiere/repertoire-des-bourses",
        "publisher": INSTITUTION, "source_type": "university", "country": "CA",
        "terms": "robots.txt has no rule for these pages; every award page in the sitemap (French)"}
PAGE = re.compile(r"^https://www\.usherbrooke\.ca/admission/couts-et-aide-financiere/bourses-et-aide-financiere/repertoire-des-bourses/details/[^/]+/?$")
LEVEL = {"1er cycle": "bachelor", "2e cycle": "master", "3e cycle": "phd", "postdoctorat": "postdoc"}
# French group words: women, Indigenous peoples (Premières Nations, Inuit, Métis), people with a disability, refugees
GROUP_FR = re.compile(r"\b(femmes?|étudiantes? seulement|autochtones?|premi[èe]res nations|inuits?|métis|situation de handicap|handicap\w*|"
                      r"réfugié\w*|enfants? d[e']|women|female|indigenous|first nations)\b", re.I)


FR_FIELDS = {"education": r"éducation|enseignement|orientation|psychoéducation",
             "arts_humanities": r"lettres|histoire|philosophie|littéra|religieux|théologie|musique|\barts?\b",
             "social_sciences": r"sciences humaines|économi|psycholog|politique|communication|sociolog|géographie|gérontologie",
             "business_law": r"gestion|administration|droit|fiscalité|comptab|finance|marketing",
             "natural_sciences": r"biolog|chimie|physique|mathémati|environnement|géomatique|télédétection|biochimie|microbiolog",
             "ict": r"informatique|génie logiciel|données",
             "engineering": r"génie",
             "health": r"médecine|santé|pharmac|physiolog|immunolog|kinésiolog|activité physique|infirmi|réadaptation|radiations",
             "services": r"service social|travail social"}


def fields_fr(text):
    """subject areas from a French list of faculties and programmes; most of the university's list means any subject."""
    t = (text or "").lower()
    got = sorted(k for k, rx in FR_FIELDS.items() if re.search(rx, t))
    return ["any"] if not got or len(got) >= 7 else got


def summary(main):
    """<div class="bourseSommaire"><dl><dt>Label</dt><dd>value</dd>..."""
    out = {}
    for dt in main.select("div.bourseSommaire dt"):
        dd = dt.find_next_sibling("dd")
        k = (clean(dt.get_text(" ", strip=True)) or "").lower()
        if k and dd:
            out[k] = clean(re.sub(r"\s+", " ", dd.get_text(" ", strip=True))) or ""
    return out


def sections(main):
    """the text under each <h2> of the award (Objectif, Critères, Conditions d'admissibilité, Documents à fournir,
    Formulaire), list items ending in semicolons."""
    out = {}
    for h in main.find_all("h2"):
        title = (clean(h.get_text(" ", strip=True)) or "").lower()
        parts = []
        for sib in h.find_next_siblings():
            if sib.name in ("h2", "h3"):
                break
            items = sib.find_all("li")
            parts.append("; ".join(x.get_text(" ", strip=True) for x in items) + ";" if items else sib.get_text(" ", strip=True))
        text = clean(" ".join(parts))
        if text and title not in out:
            out[title] = text
    return out


def convert(url, html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    main = s.select_one("main") or s.body or s
    page_text = clean(main.get_text(" ", strip=True)) or ""
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    f = summary(main)
    if not name or not f:
        return None, page_text
    sec = sections(main)
    objective = sec.get("objectif")
    criteria = sec.get("critères") or ""
    conditions = sec.get("conditions d'admissibilité")
    value = f.get("valeur") or ""
    money = re.sub(r"(\d[\d\s .,]*?)\s*\$", lambda m: "$" + re.sub(r"[\s ]", "", m.group(1)), value)  # "2000$" -> "$2000"
    line, lo, hi, cur = money_line(money, "CAD", dollar="CAD") if re.search(r"\$\s?\d", money) else (None, None, None, None)
    raw_deadline = f.get("date limite") or ""
    closes = parse_date(raw_deadline)
    rolling = bool(re.search(r"en tout temps|en continu", raw_deadline, re.I))
    levels = sorted({v for part in re.split(r",\s*", (f.get("niveaux") or "").lower()) for k, v in LEVEL.items() if part.strip() == k})
    permit = bool(re.search(r"permis d'études", criteria, re.I))
    citizens = bool(re.search(r"citoyenneté canadienne|résidence permanente", criteria, re.I))
    intl = permit or bool(re.search(r"étudiants? internationa|étudiants? étrangers?", f"{criteria} {conditions or ''}", re.I))
    dom = citizens and not intl
    where = f.get("lieu d'études") or ""
    host_inst = INSTITUTION if re.search(r"sherbrooke", where, re.I) else None
    sponsor = f.get("organisme donateur") or INSTITUTION
    words = " ".join(x for x in [objective, criteria, conditions] if x)
    limit = group_limit(name, words, words=GROUP_FR)
    if re.search(r"\bnationalité française|citoyenneté française", words, re.I):
        nationalities = ["FR"]
    else:
        nationalities = []
    category = "bursary" if re.search(r"besoins? financiers?", criteria, re.I) and not re.search(r"excellence", criteria, re.I) else \
        "fellowship" if "postdoc" in levels and len(levels) == 1 else "scholarship"
    if re.search(r"mobilité|séjour|stage à l'étranger|courts? séjours?", name, re.I):
        category = "travel_grant"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(sec.get("renseignements") or page_text[-1500:]) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    box = main.select_one("div.bourseSommaire #accordion-facultes") or main.select_one("#accordion-facultes")
    faculties = clean(box.get_text(" ", strip=True)) if box else ""
    evidence = {k: v for k, v in {"name": name, "amount": value if (lo or hi) else None, "deadline": raw_deadline if closes else None}.items() if v}
    return record(
        SOURCE, f.get("référence") or url.rstrip("/").rsplit("/", 1)[-1], name=name, url=url, apply_url=url, source_url=url, sponsor=sponsor,
        provider_type="university" if re.search(r"université|faculté|fondation de l'université", sponsor, re.I) else "foundation",
        provider_country="CA", institution=host_inst, host_countries=["CA"], levels=levels,
        fields=fields_fr(f"{name} {faculties}") if faculties else (sorted(set(fields_in(name))) or ["any"]), domestic_only=dom, intl_eligible=intl if (permit or citizens) else None,
        nationalities=nationalities, category=category, amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None,
        amount_period=period_in(value) if (lo or hi) else None, amount_note=value or None, deadline=closes,
        deadlines=[{"date": closes, "label": "Date limite"}] if closes else [], rolling=rolling, application_mode="direct",
        description=objective, eligibility=" ".join(x for x in [criteria, conditions] if x) or None, contact_emails=emails, language="fr",
        details={k: v for k, v in {"summary": f, "where_it_can_be_held": where or None, "faculties": faculties[:1500] or None, "criteria": criteria or None,
                                   "documents": sec.get("documents à fournir"), "how_to_apply": sec.get("formulaire"),
                                   "restricted_to": limit}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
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
        locs = [u.strip().replace("&amp;", "&") for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            urls |= {u for u in locs if PAGE.match(u)}
    urls = sorted(urls)
    print(f"sitemap: {len(urls)} award pages", flush=True)
    records, rejected = [], []
    for url in urls[:limit] if limit else urls:
        ref = url.rstrip("/").rsplit("/", 1)[-1]
        try:
            html = f.get(url, redirects=False)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no summary)"]})
            continue
        bad = check(r, page_text)
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

"""turn the crawl's results into what gets loaded: per school its slug (as the agents make it), country and region,
the domain it is matched on, the application links worth acting on, and a short `application` summary.
Usage: python3 -I prep.py schools.json results.jsonl out.json
"""
import collections, json, re, sys, unicodedata, urllib.parse
from datetime import date

schools_path, results_path, out_path = sys.argv[1:4]
schools = {s["key"]: s for s in json.load(open(schools_path))}

COUNTRY = {"US": "United States", "GB": "United Kingdom", "CA": "Canada", "AU": "Australia", "NZ": "New Zealand", "DE": "Germany", "FR": "France",
           "NL": "Netherlands", "IE": "Ireland", "CH": "Switzerland", "SG": "Singapore", "HK": "Hong Kong", "SE": "Sweden", "DK": "Denmark",
           "FI": "Finland", "NO": "Norway", "BE": "Belgium", "IT": "Italy", "ES": "Spain", "AT": "Austria", "JP": "Japan", "KR": "South Korea",
           "CN": "China", "MY": "Malaysia", "AE": "United Arab Emirates", "SA": "Saudi Arabia", "ZA": "South Africa", "IL": "Israel",
           "CO": "Colombia", "CL": "Chile", "EG": "Egypt", "CZ": "Czech Republic", "BR": "Brazil"}
REGION = {"US": "us", "GB": "uk", "CA": "canada", "AU": "australia_nz", "NZ": "australia_nz", "SG": "asia", "HK": "asia", "JP": "asia", "KR": "asia",
          "CN": "asia", "MY": "asia", "AE": "middle_east", "SA": "middle_east", "IL": "middle_east", "EG": "middle_east", "ZA": "africa",
          "CO": "latin_america", "CL": "latin_america", "BR": "latin_america"}


def slugify(s):  # the same as agents/recon.ts
    s = unicodedata.normalize("NFKD", s.lower())
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:80]


def reg(u):
    host = urllib.parse.urlsplit(u if "//" in u else "https://" + u).netloc.lower().split(":")[0]
    host = re.sub(r"^(www\d?|web)\.", "", host)
    parts = host.split(".")
    n = 3 if len(parts) >= 3 and parts[-2] in ("ac", "edu", "co", "com", "gov", "org") else 2
    return ".".join(parts[-n:])


def clean_name(name, country):
    if country != "US":
        return name
    n = re.sub(r"-(Main Campus|Campus Immersion)$| Campus Immersion$", "", name)
    n = re.sub(r"(?<=\w)-(?=[A-Z])", ", ", n)  # IPEDS writes campuses as "University of California-Los Angeles"
    return n


def slate_root(u):
    # slate's register/login links carry the page to return to (?r=): keep that, not the account page
    p = urllib.parse.urlsplit(u)
    q = urllib.parse.parse_qs(p.query)
    if re.search(r"/account/(register|login)", p.path) and q.get("r"):
        return q["r"][0]
    return u


GRAD = re.compile(r"grad|postgrad|master|phd|doctor|research|gsas|pgr|pgt|\bsgs\b|\bfgs\b|\bgps\b", re.I)
UNDER = re.compile(r"undergrad|first-?year|freshm|cao\.ie|GENUG|navitas|admissions\.[a-z]+\.edu/apply/?$", re.I)
# application systems that live on their own domains: a link there can belong to the school
SYSTEM_HOSTS = re.compile(r"(my\.site\.com|force\.com|elluciancrmrecruit\.com|liaisoncas\.com|applyweb\.com|embark\.com|studylink\.com|ouac\.on\.ca|educationplannerbc\.ca|uni-assist\.de|dreamapply\.com|technolutions\.net|myliaison\.com)$", re.I)
NOT_AN_APPLICATION = re.compile(r"audit|collegecreditplus|elite-student|request-?info|inquir|enquir|/visit|/event|how-to-apply", re.I)


def actionable(portal, verdict, starts, country, school_domain):
    """an application site the form-filling agent can start from: not an undergraduate system, not another school's,
    not the main website's own how-to-apply page, not an enquiry or event form"""
    if verdict not in ("application", "platform", "signin", "signup") or UNDER.search(portal) or NOT_AN_APPLICATION.search(portal):
        return False
    u = urllib.parse.urlsplit(portal)
    host = u.netloc.lower()
    if reg(portal) != school_domain and not SYSTEM_HOSTS.search(host):
        return False
    # the school's main website: an information page about applying, unless it has a sign-in form itself
    if (host.startswith("www.") or host == school_domain) and verdict not in ("signin", "signup"):
        return False
    if re.match(r"(ug|choose|undergrad\w*|admissions?)\.", host) and not GRAD.search(portal):
        return False
    # slate's /register/ pages are enquiry and event forms; its accounts are under /account/
    if re.search(r"(?<!account)/register/", u.path):
        return False
    if country in ("US", "CA") and not (starts or GRAD.search(portal)):
        return False
    return True


out = []
for line in open(results_path):
    r = json.loads(line)
    s = schools.get(r["key"], {})
    if "error" in r or not r.get("levels"):
        continue
    country = r["country"]
    app = {"checked": r["at"][:10], "source": "the school's own pages, read by scripts/apply-seed"}
    seeds = {}
    for lv in ("master", "doctoral"):
        L = r["levels"][lv]
        portal = slate_root(L["portal"]) if L.get("portal") else None
        # acted on by the form-filling agent: an application site, found from the school's graduate pages (or naming
        # graduate study itself), and not an undergraduate one. anything less is left out, the brief included
        if portal and actionable(portal, L.get("verdict"), L.get("starts"), country, reg(r["website"])):
            seeds[lv] = {"url": portal, "platform": L.get("platform"), "verdict": L.get("verdict")}
        # a page that isn't the application itself but is the school's own page about applying still helps
        info = L.get("how_to_apply") or (portal if portal and lv not in seeds and reg(portal) == reg(r["website"]) and not UNDER.search(portal) else None)
        way = {"portal": portal if lv in seeds else None, "platform": L.get("platform") if lv in seeds else None, "how_to_apply": info}
        if any(way.values()):
            app[lv] = way
    docs, refs, fees, waiver, eng, pages = collections.Counter(), collections.Counter(), [], False, {}, []
    for p in r.get("pages", []):
        q = p["req"]
        pages.append(p["url"])
        docs.update(q["documents"])
        if q.get("references_count"):
            refs[q["references_count"]] += 1
        fees += [f for f in q["fee"] if f not in fees]
        waiver = waiver or q["fee_waiver"]
        for k, v in q["english"].items():
            if v and not eng.get(k):
                eng[k] = v
    if pages:
        app.update({"asks_for": [d for d, _ in docs.most_common()], "references": refs.most_common(1)[0][0] if refs else None,
                    "fee": fees[:2], "fee_waiver_mentioned": waiver, "english": eng, "pages": pages[:6]})
    name = clean_name(r["name"], country)
    out.append({
        "key": r["key"], "name": name, "ipeds_name": r["name"] if country == "US" else None, "slug": slugify(name),
        "country": COUNTRY.get(country, country), "region": REGION.get(country, "europe"), "city": s.get("city"), "state": s.get("state"),
        "website": r["website"], "domain": reg(r["website"]), "registry_id": s.get("registry_id"),
        "application": app, "seeds": seeds,
    })

json.dump(out, open(out_path, "w"), ensure_ascii=False)
n_seed = sum(1 for o in out if o["seeds"])
print(f"{len(out)} schools, {n_seed} with an application link to act on, {sum(len(o['seeds']) for o in out)} links -> {out_path}")

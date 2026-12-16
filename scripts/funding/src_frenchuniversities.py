"""French universities' and grandes écoles' own scholarship pages (one small parser per institution; add more as they're checked):
Université Paris-Saclay, Sciences Po, Université Paris Cité, Université PSL, Sorbonne Université's foundation, Institut Polytechnique
de Paris, HEC Paris and EDHEC. Each institution's own pages are read for the award's name, amount, deadline and who may apply; a page
that lists several programmes under their own headings gives one record per programme.
Left alone: École polytechnique (403 from its server), SKEMA (a bot-protection page instead of content), ESCP and CentraleSupélec
(no scholarship page, only news and events).
Pages are in English or French; robots.txt is obeyed (Sciences Po asks for 10 s between requests); a 403 or a bot-protection page
ends the run for that site, and a redirect is followed one hop and only inside the same site.
Usage: python3 -I src_frenchuniversities.py
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup, Comment, NavigableString

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (_BLOCKS, GROUP_WORDS, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, group_limit, iso,
                    intl_in, levels_in, money_line, nationalities_in, parse_date, period_in, record, slugify, without_thresholds, write)

SOURCE = "frenchuniversities"
META = {"name": "French universities' and grandes écoles' own scholarship pages", "url": "https://www.universite-paris-saclay.fr/en/admission/scholarships-and-financial-support",
        "publisher": "each institution", "source_type": "university", "country": "FR",
        "terms": "each institution's robots.txt obeyed (Sciences Po: 10 s between requests); its own scholarship pages, English or French"}

SACLAY, SCIENCESPO, UPARIS, PSL, SORBONNE, IPP, HEC, EDHEC = ("www.universite-paris-saclay.fr", "www.sciencespo.fr", "u-paris.fr", "www.psl.eu",
                                                            "www.sorbonne-universite.fr", "www.ip-paris.fr", "www.hec.edu", "www.edhec.edu")
NAMES = {SACLAY: ("saclay", "Université Paris-Saclay"), SCIENCESPO: ("sciencespo", "Sciences Po"), UPARIS: ("upc", "Université Paris Cité"),
         PSL: ("psl", "Université PSL"), SORBONNE: ("sorbonne", "Sorbonne Université"), IPP: ("ippp", "Institut Polytechnique de Paris"),
         HEC: ("hec", "HEC Paris"), EDHEC: ("edhec", "EDHEC Business School")}
DELAY = {SCIENCESPO: 10}  # robots.txt Crawl-delay


class Wall(Exception):
    """403 or a bot-protection page: the site is left alone for the rest of the run."""


class Pages:
    """fetching with a Fetcher per site (its own crawl-delay), a redirect followed one hop and only inside the same site."""

    def __init__(self):
        self.f, self.dead = {}, set()

    def get(self, url):
        host = urllib.parse.urlsplit(url).netloc
        if host in self.dead:
            raise Wall(host)
        f = self.f.setdefault(host, Fetcher(delay=DELAY.get(host, 2)))
        try:
            html = f.get(url, redirects=False)
        except HTTPError as e:
            if e.status == 403:
                self.dead.add(host)
                raise Wall(host)
            if 300 <= e.status < 400 and e.location:
                p = urllib.parse.urlsplit(e.location)
                target = f"https://{host}{p.path}" + (f"?{p.query}" if p.query else "")
                if p.netloc.lower() != host or not p.path or target == url:
                    raise
                url, html = target, f.get(target, redirects=False)  # one hop
            else:
                raise
        if len(html) < 3000 and "_Incapsula_Resource" in html:
            self.dead.add(host)
            raise Wall(host)
        return url, html


# ---------- reading a page ----------

def outline(html):
    """[(level, heading, [lines])] in page order; level 0 is the text before the first heading."""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "template", "nav", "footer", "form", "aside", "svg"]):
        t.decompose()
    main = s.select_one("main") or s.select_one("[role=main]") or s.body or s
    entries, line = [[0, None, []]], []

    def end():
        t = clean("".join(line))
        line.clear()
        if t:
            entries[-1][2].append(t)

    def walk(el):
        for c in el.children:
            if isinstance(c, Comment):
                continue
            if isinstance(c, NavigableString):
                line.append(str(c))
                continue
            if c.name in ("script", "style", "noscript", "template"):
                continue
            m = re.fullmatch(r"h([1-6])", c.name or "")
            if m:
                end()
                entries.append([int(m.group(1)), clean(c.get_text(" ", strip=True)), []])
                continue
            block = c.name in _BLOCKS
            if block:
                end()
            walk(c)
            if block:
                end()

    walk(main)
    end()
    return entries


def page_text(entries):
    return "\n".join(x for lvl, head, lines in entries for x in ([head] if head else []) + lines)


SUBLABEL = re.compile(r"^(eligibility|eligible programs?|eligible programmes?|amount( awarded)?|application( process| deadline| procedure)?|decision date|selection criteria|"
                      r"number of awards|funding type|additional information|your application|personal financial statement|programs?|results?|duration|"
                      r"deadline|how to apply|who can apply|éligibilité|montant|date limite|candidature)\b", re.I)


def item_entries(entries, level, h2=None, is_item=None):
    """the programmes a page lists under headings of one level: [(name, text)]. The labelled lines under a programme
    ("Eligibility", "Amount Awarded", "Application Deadline") belong to it, with the label and its text on one line;
    a heading above the level ends it. h2: regex a programme's section heading (level above) must match."""
    out, cur, section = [], None, None
    for lvl, head, lines in entries:
        if lvl and lvl < level:
            cur, section = None, head
            continue
        if lvl == level and head and not SUBLABEL.match(head) and (is_item is None or is_item(head)) and (h2 is None or (section and re.search(h2, section, re.I))):
            cur = [head, lines[:]]
            out.append(cur)
        elif cur is not None and lvl >= level:
            if lvl > level or not head or SUBLABEL.match(head):
                if head:
                    lines = [f"{head}: {lines[0]}" if lines else head] + lines[1:]
                cur[1].extend(lines)
            else:
                cur = None  # another heading of the same level that isn't a programme
        elif lvl == level:
            cur = None
    return [(n, "\n".join(ls)) for n, ls in out]


# ---------- the facts ----------

def sentences(text):
    return [s.strip() for line in (text or "").split("\n") for s in re.split(r"(?<=[.;!?])\s+", line) if s.strip()]


# sentences with a sum that is not the award's value: a limit on other funding, a file size, tuition
NOT_AWARD = re.compile(r"ineligible|not eligible|inéligible|other funding|autre financement|exceed|\babove\b|au-delà|plus de|more than|supérieur|\b[KM]B\b|\.pdf|"
                       r"\bkm\b|deposit|income|revenu|inferior|inférieur|less than|moins de|^eligibility|salary|salaire|per day|par jour|/day|\b(tuition|frais de scolarit[ée]|fees?)\b.{0,40}\b(are|is|sont|est|of)\b.{0,15}€\s?\d", re.I)


MONEY = re.compile(r"\d[\d\s .,]*\s?(?:€|euros?\b|EUR\b)|(?:€|EUR\s)\s?\d[\d\s.,]*")


def percent_in(text):
    """the sentence of a tuition reduction in percent ("up to 50% off tuition fees")."""
    for s in sentences(text):
        if re.search(r"\d{1,3}\s?%", s) and re.search(r"reduction|off\b|waiver|discount|réduction|exonér|remise", s, re.I) and not NOT_AWARD.search(s):
            return s[:300]
    return None


def amount_in(text):
    """(quote, min, max, currency, period) of the first sentence that states an amount in euros, income limits and sums that
    aren't the award left out; the quote is the part of the sentence around the amount. Two amounts count as a range only
    when joined by "to"/"à"/a dash."""
    for s in sentences(text):
        found = list(MONEY.finditer(s))
        if not found or NOT_AWARD.search(s):
            continue
        a, b = found[0].start(), found[0].end()
        if len(found) > 1 and re.fullmatch(r"\s*(?:to|à|-|–|—|and|et)\s*", s[b:found[1].start()]):
            b = found[1].end()
        line, lo, hi, cur = money_line(without_thresholds(s[a:b]), "EUR", dollar=None)
        if lo is not None and cur == "EUR":
            qa, qb = max(0, a - 90), min(len(s), b + 50)
            qa = s.rfind(" ", 0, qa) + 1 if qa else 0
            qb = s.find(" ", qb) if s.find(" ", qb) != -1 else len(s)
            return s[qa:qb].strip(), lo, hi, cur, period_in(s)
    return None, None, None, None, None


DEADLINE = re.compile(r"deadline|date limite|date de clôture|closing date|apply by|no later than|au plus tard|jusqu['’]au|\buntil\b|avant le|at the latest|"
                      r"candidatures? (?:du|ouvertes?)|applications? (?:open\b|are open|must)|from .{3,40} to .{3,40} 20\d\d|candidatez|déposer? (?:votre|leur) (?:dossier|candidature)", re.I)


def last_date(s):
    """the closing date of a sentence naming a period ('du 12 octobre 2026 au 3 novembre 2026' -> 3 November)."""
    pieces = re.split(r"\s(?:au|à|to|until|jusqu['’]au|and|et|–|—)\s", s)
    for piece in reversed(pieces):
        d = parse_date(piece)
        if d:
            return d
    return parse_date(s)


STRONG = re.compile(r"deadline|date limite|date de clôture|closing date|apply by|no later than|au plus tard|at the latest", re.I)
APPLYING = re.compile(r"appl|candidat|submi|dossier|postul|déposer|inscri", re.I)


def deadline_in(text):
    for s in sentences(text):
        if DEADLINE.search(s) and (STRONG.search(s) or APPLYING.search(s)) and not re.search(r"decision|results?|résultats?|announced|notified|opening|ouverture|coordinators|doctoral schools|feedback|supervisors", s, re.I):
            d = last_date(s)
            if d:
                return s, d
    return None, None


ADJ = re.compile(r"\b([A-Z][a-z]+)(?:\s+(?:and|or|et|ou)\s+[A-Z][a-z]+)?\s+(?:nationality|nationals?|citizens?|candidates?|students?|applicants?)\b")
FR_INTL = re.compile(r"(foreign nationality|nationalité étrangère|étudiants? internationaux|étudiantes? internationales?|étudiants? étrangers?|non-?(?:EU|European|EEA)|"
                     r"outside (?:of )?the (?:EU|European)|candidats? non-?français|non-French|international (?:students?|applicants?|candidates?|PhD|master)|"
                     r"international (?:and|or) )", re.I)
GROUP_FR = re.compile(GROUP_WORDS.pattern[:-3] + r"|femmes?|étudiantes? seulement|handicap\w*|réfugié\w*)\b", re.I)
EN_ONLY = {"International", "European", "French", "Master", "Doctoral", "Graduate", "Undergraduate", "Eligible", "Eligibility"}


NEG = re.compile(r"not eligible|ineligible|are excluded|excluding|not open to|cannot apply|except|unless|not be eligible|are not|do not qualify|\b(?:EU|EEA)\b|European Union", re.I)


def positive_lines(text):
    """the text without the sentences and lists of who may NOT apply ("Students who are not eligible are:" and its bullets)."""
    out, skipping = [], False
    for line in text.split("\n"):
        if skipping:
            if line.endswith(".") or re.match(r"The\b", line):
                skipping = False
            else:
                continue
        if NEG.search(line):
            skipping = line.rstrip().endswith(":")
            continue
        out.append(line)
    return "\n".join(out)


def nationalities(text):
    text = positive_lines(text).replace("\n", ". ")  # a line is a sentence
    out = set(nationalities_in(text, "FR"))
    for m in ADJ.finditer(text):
        if m.group(1) in EN_ONLY:
            continue
        c = {"Korean": "KR"}.get(m.group(1)) or iso(m.group(1))
        if c and c != "FR":
            out.add(c)
    if re.search(r"People['’]s Republic of China", text):
        out.add("CN")
    if re.search(r"être de nationalité française|de nationalité française", text) and not re.search(r"étudiants? internationaux", text):
        out.add("FR")
    return sorted(out)


LEVEL_FR = [("postdoc", r"post-?doc\w*"), ("phd", r"doctorat\w*|thèses?\b|\bphd\b|doctoral"), ("master", r"\bmasters?\b|\bM[12]\b|\bmba\b"),
            ("bachelor", r"licence|bachelor|\bBUT\b|undergraduate|baccalaur")]


def levels_of(text):
    t = text or ""
    return sorted({k for k, rx in LEVEL_FR if re.search(rx, t, re.I)} | {x for x in levels_in(t) if x in ("phd", "postdoc", "master", "bachelor")})


def eligibility_in(entries, items_text=None):
    if items_text is not None:
        m = re.search(r"(?m)^(?:Eligibility|Éligibilité|Eligible programs?|Profiles?|Who can apply|Profils?)\s*:\s*(.+)$", items_text, re.I)
        return clean(m.group(1)) if m else None
    parts = [x for lvl, head, lines in entries if head and re.search(r"eligib|critères|admissib|who|conditions", head, re.I) for x in lines]
    return clean("\n".join(parts))[:1500] if parts else None


def description_in(text):
    got = []
    for line in (text or "").split("\n"):
        if len(line) > 60 and not re.fullmatch(r"[A-Za-z ]+: .{0,40}", line):
            got.append(line)
        if sum(map(len, got)) > 350:
            break
    return clean(" ".join(got))[:700] if got else None


def award(inst, url, name, text, lang, ref, entries_text, eligibility=None, extra=None):
    """one scholarship as a pending record: (institution host, the fields the record is built from)."""
    return dict(inst=inst, url=url, name=name, text=text, lang=lang, ref=ref, page=entries_text, eligibility=eligibility, extra=extra or {})


def single(pages, inst, url, lang, ref=None, name=None, only=None):
    """a page that is one scholarship: its h1 is the name. only: regex of the heading of the one section that is the award.
    None when the page is gone or robots.txt says no."""
    try:
        url, html = pages.get(url)
    except (HTTPError, Blocked):
        return None
    entries = outline(html)
    page = page_text(entries)
    i1 = next((i for i, e in enumerate(entries) if e[0] == 1 and e[1]), None)
    h1 = entries[i1][1] if i1 is not None else None
    title = name or h1
    body = entries[i1:] if i1 is not None else entries  # what comes before the h1 is the site's menu
    if only:
        i = next(i for i, e in enumerate(body) if e[1] and re.search(only, e[1], re.I))
        end = next((j for j, e in enumerate(body[i + 1:]) if e[0] and e[0] <= body[i][0]), len(body))
        body = body[i:i + 1 + end]
    text = "\n".join(x for lvl, head, lines in body for x in ([head] if head and not (lvl == 1 and head == h1) else []) + lines)
    slug = urllib.parse.urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1]
    return award(inst, url, title, text, lang, f"{NAMES[inst][0]}/{ref or slug}", page, eligibility_in(body), {"name_quote": body[0][1] if only else h1} if (only or (name and name != h1)) else None)


def listed(pages, inst, url, lang, level, h2=None, is_item=None, ref=None):
    """a page that lists several programmes under their own headings: one award each."""
    try:
        url, html = pages.get(url)
    except (HTTPError, Blocked):
        return []
    entries = outline(html)
    page = page_text(entries)
    slug = ref or urllib.parse.urlsplit(url).path.rstrip("/").rsplit("/", 1)[-1]
    return [award(inst, url, name, text, lang, f"{NAMES[inst][0]}/{slug}#{slugify(name, 50)}", page, eligibility_in(None, text))
            for name, text in item_entries(entries, level, h2, is_item)]


# ---------- one parser per institution ----------

def saclay(pages):
    base = f"https://{SACLAY}"
    out = [single(pages, SACLAY, base + p, lang) for p, lang in [
        ("/en/admission/bourses-et-aides-financieres/france-excellence-eiffel-scholarship", "en"),
        ("/en/admission/bourses-et-aides-financieres/international-masters-scholarships-program", "en"),
        ("/en/admission/bourses-et-aides-financieres/application-idex-international-internship-grant", "en"),
        ("/en/csc-joint-doctoral-programme-universite-paris-saclay-and-chinese-scholarship-council", "en"),
        ("/en/recherche/chateaubriand-fellowship-program", "en"),
        ("/en/adi-international-doctoral-cotutelle-funding-programme-2026", "en"),
        ("/research/international-programmes/fulbright-universite-paris-saclay-bourses-sortantes", "fr"),
        ("/quantum-saclay-bourse-de-mobilite-internationale", "fr"),
    ]]
    return out


SP_BASE = f"https://{SCIENCESPO}/students/en/fees-funding/bursaries-financial-aid"
SP_LISTS = [f"{SP_BASE}/{x}/" for x in ("scholarships-non-european-students", "scholarships-european-students", "scholarships-french-students", "mobility-grants")]


def sciencespo(pages):
    """every scholarship page the three lists of scholarships (non-European, European, French students) and the mobility grants link to
    on Sciences Po's own site, plus the Mastercard Foundation executive master's scholarship."""
    seen, out = set(SP_LISTS) | {SP_BASE + "/"}, []
    for lst in SP_LISTS:
        try:
            _, html = pages.get(lst)
        except (HTTPError, Blocked):
            continue
        main = BeautifulSoup(html, "lxml").select_one("main") or BeautifulSoup(html, "lxml")
        for a in main.select("a[href]"):
            u = urllib.parse.urljoin(lst, a["href"]).split("#")[0].rstrip("/") + "/"
            if u.startswith(SP_BASE + "/") and u not in seen:
                seen.add(u)
                if re.search(r"loan|guide", u):  # loans and a guide to other foundations' scholarships are not scholarships
                    continue
                out.append(single(pages, SCIENCESPO, u, "en"))
    out.append(single(pages, SCIENCESPO, f"https://{SCIENCESPO}/executive-education/en/admission/scholarship-executive-master-policies-management-development-potential-africa/", "en",
                      name="Mastercard Foundation Scholars Program: African Potential Executive Master's (Sciences Po Executive Education)"))
    return out


def uparis(pages):
    base = f"https://{UPARIS}"
    out = []
    for p in ["/bourse-dexcellence-eiffel-2027/", "/appels-a-candidatures-smarts-up-candidatez-pour-une-bourse-de-mobilite-entrante/",
              "/appel-a-candidatures-smarts-up-bourses-de-mobilite-sortante-en-master/", "/appel-a-projets-lum6p-et-upcite-proposent-deux-bourses-de-these-en-cotutelle/",
              "/aide-de-la-direction-des-relations-internationales/", "/aides-a-la-mobilite-ministere-de-lenseignement-superieur-et-de-la-recherche-mesr/",
              "/paris-nus-appel-a-propositions-bourse-de-doctorat-2024/"]:
        out.append(single(pages, UPARIS, base + p, "fr"))
    return out


def psl(pages):
    # the French government's and the EU's programmes the page also lists (Eiffel, Europa, CROUS, Erasmus+, the Region's grants) are not PSL's own
    return listed(pages, PSL, f"https://{PSL}/en/admission/scholarships-and-grants-for-graduate-students/", "en", 3,
                  h2=r"^(?!.*government)(?!.*social criteria).*(grants|scholarships|fellowships|mobility)", is_item=lambda h: not re.search(r"erasmus|region ile|crous", h, re.I))


def sorbonne(pages):
    return listed(pages, SORBONNE, f"https://{SORBONNE}/universite/fondation-sorbonne-universite/nos-projets/bourses-et-diplomes", "fr", 3, h2=r"quatre programmes de bourses")


def ippp(pages):
    base = f"https://{IPP}/en"
    return [single(pages, IPP, base + "/education/useful-information/scholarships", "en", ref="phd-track", name="IP Paris PhD Track excellence scholarships", only=r"PhD track"),
            single(pages, IPP, base + "/research/interdisciplinary-centers/e4h/call-for-projects/postdoctoral-fellowship", "en"),
            single(pages, IPP, base + "/research/interdisciplinary-centers/e4h/call-for-projects/bme-conference-fellowships", "en")]


def hec(pages):
    base = f"https://{HEC}"
    # the "external scholarships" and the page of external funding list other organisations' awards: not read
    out = listed(pages, HEC, base + "/en/hec-paris-scholarships", "en", 3, h2=r"scholarships")
    out += listed(pages, HEC, base + "/en/mba-executive-mba/mba/admissions/fees-funding/scholarships", "en", 3, h2=r"Discover the HEC Paris Scholarships", ref="mba-scholarships")
    out += listed(pages, HEC, base + "/en/mba-executive-mba/executive-mba/admissions/fees-funding/scholarships", "en", 3, h2=r"Scholarships", ref="emba-scholarships")
    for p, lang in [("/en/cost-living-scholarship", "en"), ("/en/special-phd-fellowship-economics-mentorship", "en"),
                    ("/fr/l-ecole/egalite-des-chances/bourses-prepa", "fr"), ("/fr/l-ecole/egalite-des-chances/bourses-sociales-grande-ecole-masters", "fr")]:
        out.append(single(pages, HEC, base + p, lang))
    return out


def edhec(pages):
    base = f"https://{EDHEC}"
    out = listed(pages, EDHEC, base + "/en/student-experience/business-school-financial-aid", "en", 4, ref="financial-aid", is_item=lambda h: bool(re.search(r"scholarship|bourse", h, re.I)))
    # the master's page's own list of schemes repeats the financial-aid page; its co-financed (embassy) scholarship is added
    out += listed(pages, EDHEC, base + "/en/programmes/masters-degree/scholarships", "en", 3, ref="master-scholarships", is_item=lambda h: bool(re.search(r"co-financed scholarship", h, re.I)))
    return out


INSTITUTIONS = [saclay, sciencespo, uparis, psl, sorbonne, ippp, hec, edhec]


# ---------- the records ----------

def convert(a):
    inst, text, name = a["inst"], a["text"], a["name"]
    short, institution = NAMES[inst]
    elig = a["eligibility"]
    who = elig or text
    line, lo, hi, cur, period = amount_in(text)
    dl_line, deadline = deadline_in(text)
    nats = nationalities(f"{elig or ''}\n{text[:1500]}")
    if len(nats) > 3:  # a long list of countries is read as no limit rather than guessed
        nats = []
    said, shut = intl_in(who)
    dom, intl = None, None
    if (said or FR_INTL.search(who)) and not shut:
        dom, intl = False, True
    elif shut:
        dom, intl = True, False
    elif nats and "FR" not in nats:
        dom, intl = False, True
    if re.search(r"fiscally domiciled in France|domiciliés? fiscalement en France", text):
        dom, intl = True, False
    groups = GROUP_FR if a["lang"] == "fr" else GROUP_WORDS
    limit = group_limit(name, re.sub(r"[^.\n]*(?:maternity|pregnan|parental)[^.\n]*[.\n]?", " ", who[:1500], flags=re.I), words=groups)
    levels = levels_of(f"{name} {text[:900]}")
    pct_line = None if lo is not None else percent_in(text)
    category = category_of(f"{name} {line or pct_line or ''}")
    if category == "scholarship" and re.search(r"fellowship", name, re.I):
        category = "fellowship"
    if category == "scholarship" and re.search(r"\baides? .{0,15}mobilit|mobility (grants?|aid)|mobilité sortante|bourses? de mobilité sortante", name, re.I):
        category = "travel_grant"
    emails = sorted({e for e in re.findall(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text)})[:3]
    apply = "automatic" if re.search(r"automatically considered|no (?:additional )?(?:application|documentation)|aucune candidature|automatiquement", text, re.I) else "direct"
    ev = {k: v for k, v in {"name": a["extra"].get("name_quote") or name, "amount": line if lo is not None else None, "deadline": dl_line if deadline else None}.items() if v}
    if pct_line:
        ev["amount"] = pct_line
    return record(
        SOURCE, a["ref"], name=name, url=a["url"], apply_url=a["url"], source_url=a["url"], sponsor=institution, provider_type="university", institution=institution,
        provider_country="FR", host_countries=["FR"], levels=levels, fields=fields_in(name) or [], nationalities=nats, domestic_only=dom, intl_eligible=intl,
        category=category, amount_min=lo, amount_max=hi, currency=cur, amount_period=period if lo is not None else None, amount_note=line if lo is not None else pct_line,
        deadline=deadline, deadlines=[{"date": deadline, "label": "Deadline"}] if deadline else [], application_mode=apply,
        description=description_in(text), eligibility=elig, contact_emails=emails, language=a["lang"],
        details={k: v for k, v in {"restricted_to": limit, "deadline_text": dl_line if deadline else None}.items() if v},
        evidence=ev, review_state="auto_verified",
    )


def main():
    pages = Pages()
    records, rejected = [], []
    for parse in INSTITUTIONS:
        try:
            awards = parse(pages)
        except (HTTPError, Blocked, Wall) as e:
            rejected.append({"source_ref": parse.__name__, "name": None, "problems": [f"{type(e).__name__}: {e}"[:200]]})
            continue
        for a in awards:
            if not a:
                continue
            r = convert(a)
            bad = check(r, a["page"])
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)


if __name__ == "__main__":
    main()

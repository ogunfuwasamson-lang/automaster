"""The scholarship pages on Campus France's country sites (www.<country>.campusfrance.org): each French embassy's Campus France
office lists the French government and co-funded scholarships open to that country's students (Eiffel Excellence, Charpak,
MOPGA, the embassy's own and co-financed programmes, university and foundation awards it relays). Twenty sites are read
(www.india.campusfrance.org and www.inde.campusfrance.org are one site, read once, through the address its own sitemap
uses). Each site's sitemap lists its pages (http, and for India under the inde name); the pages whose address names a
scholarship (bourse, scholarship, financement, funding, charpak, eiffel, grant) are read. Only a page that describes one
programme is kept (what it is, who it is for, what it covers, a deadline, how to apply); an index, a general guide, a
list of results or recipients, a news item without programme details and an event listing are rejected with the reason.
A programme is announced again every year and in several languages; one record per programme name per site is kept, the
latest edition. A programme on a country's site is for that country's students unless the page says it is open to
everyone. robots.txt (Drupal's standard file) does not disallow these pages and sets no crawl-delay. Pages are in
English or French (a few in Vietnamese, Turkish, Thai, Japanese or Indonesian, which are left out as unreadable).
Usage: python3 -I src_campusfrancecountries.py [max_pages_per_site]
"""
import os
import re
import sys
import unicodedata

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, parse_date, period_in, record, requirements_in, sections, slugify, without_thresholds,
                    write)

SOURCE = "campusfrancecountries"
META = {"name": "Campus France's country sites: scholarships", "url": "https://www.campusfrance.org/",
        "publisher": "Campus France (French embassies' country offices)", "source_type": "government", "country": "FR",
        "terms": "robots.txt (Drupal's standard file) does not disallow these pages; every scholarship page in each country site's sitemap"}
PAGE = re.compile(r"bourse|scholarship|financement|funding|charpak|eiffel|grant", re.I)
# host name -> (country code, English name of the country as the page's sponsor line uses it)
SITES = {"india": ("IN", "India"), "indonesie": ("ID", "Indonesia"), "turquie": ("TR", "Turkey"), "ghana": ("GH", "Ghana"),
         "liban": ("LB", "Lebanon"), "vietnam": ("VN", "Vietnam"), "pakistan": ("PK", "Pakistan"), "kenya": ("KE", "Kenya"),
         "maroc": ("MA", "Morocco"), "tunisie": ("TN", "Tunisia"), "thailande": ("TH", "Thailand"), "philippines": ("PH", "the Philippines"),
         "nigeria": ("NG", "Nigeria"), "algerie": ("DZ", "Algeria"), "senegal": ("SN", "Senegal"), "japon": ("JP", "Japan"),
         "bangladesh": ("BD", "Bangladesh"), "egypte": ("EG", "Egypt"), "coree": ("KR", "South Korea"), "usa": ("US", "the United States")}
ALIASES = {"india": {"india", "inde"}}  # one site under two names: its sitemap lists the pages under the second
SKIP_PREFIX = {"vi", "tr", "th", "ja", "id", "ko", "ar", "zh"}  # languages the page reader does not read (a page in the site's other languages)

# ---- what is not one scholarship programme ----
RESULTS = re.compile(r"\b(results?|résultats?|recipients?|winners?|laur[ée]ats?|laureates?|selected (candidates|students)|shortlisted|"
                     r"list of (selected|successful)|listes? des|announcement of)\b", re.I)
GUIDE = re.compile(
    r"^(les |the )?(bourses?|scholarships?|programmes? de bourses|scholarship programs?|scholarship programmes?)( et financements?| and funding)?\s*[!.]?$|"
    r"^(finance your|financing your|s'informer|cost\b|le co[uû]t|how to|steps to|tips|faq|organi[sz]ing your)|\bfaq\b|\bimplementation\b|"
    r"\bscholarship search|search engine|\binstitutional scholarships\b|\bco.?financed scholarships\b|"
    r"^(the |les? )?(scholarships?|bourses?) (for|to|pour|destin\w+ (aux|à)) [\w\s'’-]{0,40}(students?|filipinos?|[ée]tudiants?|women|femmes)( \w+)?( in france| en france)?\s*$|^scholarships? for the 20\d\d|"
    r"\b(ministry|regional authorities|scholarship holders?|exon[ée]rations)\b|\bfestival\b|\bexplore eiffel tower\b|\brevalorisation\b|"
    r"\beu funding\b|\bgrants,? scholarships,? and fellowships\b|\bscholarship holders? day\b|\bprogrammes? de bourses( de l.institut\b.*)?$|"
    r"\bbourses? et dispositif\b|\bbourses? de mobilit[ée] [ée]tudiante\b|\bregional scholarships? opportunities\b", re.I)
NEWS = re.compile(r"\b(erc (starting|synergy|advanced|consolidator)|gobelins and netflix|french government releases)\b", re.I)
CALL_WORDS = re.compile(r"\b(call(s)? for (application|applications|candidates?|proposals?)|call for project proposal|open call|appel(s)? [àa] (candidatures?|bourses?)|"
                        r"appel [àa] candidature|campagne d.inscription ouverte pour|campagne de bourses?|lancement de l.appel [àa] candidatures? (20\d\d )?(pour )?(le |les |la |l.)?"
                        r"(programme de )?|now open|is open|opens?|ouverte?s?|launch(es|ed)?|applications? (are )?open|candidatures? ouvertes?)\b", re.I)
# the words a programme page has (who it is for, what it gives, how to apply)
WHO = re.compile(r"\b(eligib\w*|open to|students?|étudiants?|candidates?|candidats?|applicants?|citizens?|nationals?|ressortissants?|éligib\w*|profil|nationalit\w*|"
                 r"chercheurs?|researchers?|doctorants?|boursiers?|s.adresse|addressed to|scholars?|graduates?|diplômés?|titulaires?)\b", re.I)
PROG_HEAD = re.compile(r"scholarship|bourse|beasiswa|fellowship|programme|program\b|eiffel|mopga|\baward\b|erasmus|idex|grant\b|prize|prix\b|rifaa|smarts|"
                       r"make our planet|ph\.?d\b|master|doctora", re.I)
NOT_PROG_HEAD = re.compile(r"campus bourses|ministry|ministère|regional authorities|collectivit|mobility scholarships? for|bourses? de mobilit[ée] d.erasmus|"
                           r"guide|r[ée]glementation|regulations?|how to|comment|apply|candidater|procedure|proc[ée]dure|selection|s[ée]lection|"
                           r"eligib|[ée]ligib|document|timeline|calendar|deadline|dates?\b|faq|q\d|step|contact|benefit|coverage|fields? of study|domaines?|"
                           r"qui |who |similar|same topic|notification|beneficiar|former|erasmus programmes|find scholarships|moteur|search|tool|outil|campagne d|institutions|"
                           r"types? (de|of)|different types|^(under)?graduate scholarships$|provider scholarships|research funding|funding for|"
                           r"^(les |the )?(bourses?|scholarships?)$|^scholarships?$", re.I)
VALUE = re.compile(r"(€|\beuros?\b|\bEUR\b|\bstipend|allowance|monthly|per month|tuition|cover(s|ed|age)?\b|prise en charge|allocation|couvr\w+|"
                   r"mensuel\w*|billet|ticket|insurance|assurance|social security|exemption|exon[ée]r\w+|funding|financ\w+|fully funded|waiver|frais)", re.I)
HOW = re.compile(r"\b(appl(y|ication|ications|ied)|candidatur\w*|postuler|deadline|date limite|dossiers?|how to|submit|déposer|inscri\w+|apply)\b", re.I)

FR_WORDS = re.compile(r"\b(les|des|une|pour|dans|est|sont|aux|avec|vous|ainsi|candidatures?|bourses?|étudiants?|étrangers?|doivent|peuvent|être|cette)\b", re.I)
EN_WORDS = re.compile(r"\b(the|and|for|with|are|is|will|students?|scholarships?|applicants?|must|can|should|your|their|have|from|this|that)\b", re.I)
# words that limit an award to a group, in French as well as English
GROUP_FR = re.compile(r"\b(women|female|femmes?|étudiantes? seulement|refugees?|réfugié\w*|handicap\w*|disabilit\w*|disabled|"
                      r"(?:son|daughter|child|children)s? of|enfants? d[e'])\b", re.I)
EVERYONE = re.compile(r"\b(open to (all|any|every)( \w+)? (nationalit\w+|international students|students? worldwide|countries)|"
                      r"students? of all nationalit\w+|all nationalit\w+ (can|may|are)|toutes? (les )?nationalit\w+|"
                      r"from any country|worldwide|[ée]tudiants? de toutes nationalit\w+)\b", re.I)
HEAD_ELIG = re.compile(r"eligib|who (can|may|is)|conditions|criteria|requirements?\b|profile|profil|crit[èe]res|admissib|[ée]ligib|candidates? (must|should)|applicant", re.I)
HEAD_HOW = re.compile(r"apply|application|procedure|proc[ée]dure|candidature|postuler|how to|comment|dossier|documents|selection", re.I)
BENEFIT = re.compile(r"stipend|allowance|monthly|per month|a month|\bcover|grant of|scholarship of|amount|montant|mensuel|allocation|indemnit|"
                     r"bourse (de|d')|prise en charge|financ|lump sum|fully funded|worth|valeur|up to|jusqu|tuition|frais de scolarit", re.I)
COST = re.compile(r"cost of living|you will need|budget|visa fee|application fee|fees? (are|is|of)\b|frais de dossier|co[uû]t de la vie|rent|loyer|"
                  r"pay(ing)? (for|a)|à payer|registration fee|campus france fee|average", re.I)
DEADLINE_WORDS = re.compile(r"\b(deadline|closing date|close[sd]?|closes|apply (before|by|until)|applications? (are |is )?(open|accepted|received)? ?(until|before|by)|"
                            r"submitted (by|before)|no later than|date limite|date de clôture|clôture|avant le|au plus tard|jusqu.au|until|due (on|by)|"
                            r"must be (received|submitted)|last date|dernier délai|à partir du|limit date)\b", re.I)
DATE = re.compile(r"\b\d{1,2}(?:st|nd|rd|th|er)?\s+(?:of\s+)?[^\W\d_]{3,9}\.?,?\s+20\d\d\b|\b[^\W\d_]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d\d\b|"
                  r"\b\d{1,2}[./]\d{1,2}[./]20\d\d\b|\b20\d\d-\d\d-\d\d\b")
# a date for the decision, the results, the start or an interview is not the deadline to apply
NOT_A_DEADLINE = re.compile(r"\b(results?|r[ée]sultats?|decisions?|d[ée]cisions?|notif\w*|announce\w*|publication|published|interviews?|entretiens?|"
                            r"selected|s[ée]lectionn\w*|arrival|arriv[ée]e|departure|d[ée]part|start(s|ing)?|commence\w*|d[ée]but)\b", re.I)
NOT_PROGRAMME_STUB = re.compile(r"va bient[oô]t ouvrir|will open soon|coming soon|sera bient[oô]t", re.I)
# the recurring programmes: the same one under a new year or in another language is one record
PROGRAMMES = [("eiffel", r"eiffel"), ("charpak lab", r"charpak lab"), ("charpak master", r"charpak master"), ("charpak exchange", r"charpak exchange"),
              ("raman charpak", r"raman charpak"), ("mopga", r"mopga|mogpa|make our planet great"), ("lpdp doctorat", r"lpdp.*(doctorat|phd|doctoral)|(doctorat|phd).*lpdp"),
              ("lpdp master", r"lpdp"), ("isdb", r"isdb|banque islamique|islamic development bank"), ("safar", r"\bsafar\b"), ("forsa", r"\bforsa\b"),
              ("kartini", r"kartini"), ("prestij", r"prestij"), ("rifaa", r"rifaa"), ("religious studies", r"theolog|religieu|religion|religious"),
              ("erasmus plus", r"erasmus\+|erasmus plus"), ("boutmy", r"boutmy"), ("tev", r"\btev\b"), ("french plus", r"french ?\+")]


def host_of(url):
    return re.match(r"https?://([^/]+)", url).group(1).lower()


ID_WORDS = re.compile(r"\b(yang|dan|untuk|dengan|beasiswa|pendaftaran|bagi|dari|adalah|ini|akan|pelamar|program|berkas|persyaratan|menanggung)\b", re.I)
TR_WORDS = re.compile(r"\b(ve|bir|için|ile|burs\w*|başvuru\w*|olan|bu|çok|öğrenci\w*)\b", re.I)
VI_CHARS = re.compile(r"[ăơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]", re.I)


def lang_of(url, text):
    """fr, en, or the code of a language the reader does not read (vi, tr, th, ja, ko, id); None when there is too little text to tell."""
    t = text[:6000]
    letters = len(re.findall(r"[^\W\d_]", t)) or 1
    for code, rx in (("th", r"[\u0e00-\u0e7f]"), ("ja", r"[\u3040-\u30ff\u4e00-\u9fff]"), ("ko", r"[\uac00-\ud7af]")):
        if len(re.findall(rx, t)) / letters > 0.2:
            return code
    scores = {"fr": len(FR_WORDS.findall(t)), "en": len(EN_WORDS.findall(t)), "id": len(ID_WORDS.findall(t)), "tr": len(TR_WORDS.findall(t)),
              "vi": len(VI_CHARS.findall(t)) // 4}
    best = max(scores, key=scores.get)
    if scores[best] < 12:
        m = re.match(r"https?://[^/]+/([a-z]{2})/", url)
        return m.group(1) if m and m.group(1) in SKIP_PREFIX else None
    return best


def ascii_lower(s):
    return unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()


def programme_key(name):
    """one programme under any year, call wording or language: the recurring ones by their name, any other by its name
    without the year and the call words."""
    t = ascii_lower(name)
    for key, rx in PROGRAMMES:
        if re.search(rx, t):
            return key
    t = re.sub(r"\b20\d\d(\s?[-/–]\s?(20)?\d\d)?\b", " ", t)
    t = CALL_WORDS.sub(" ", t)
    t = re.sub(r"\b(programme|program|bourses?|scholarships?|the|le|la|les|l|d|de|du|des|of|for|pour|a|an)\b", " ", t)
    return re.sub(r"\W+", " ", t).strip() or t


def edition_year(name, url):
    """the latest year a title (or address) names, 0 for none."""
    return max([int(y) for y in re.findall(r"\b(20\d\d)\b", f"{name} {url}")] or [0])


def lines_of(el):
    """the lines of an element, one per block, a heading line ending in a colon joined with the line after it."""
    out = []
    for head, text in sections(None, within=el):
        for ln in ([head] if head else []) + (text.split("\n") if text else []):
            ln = clean(ln)
            if ln:
                out.append(ln)
    merged = []
    for ln in out:
        if merged and (merged[-1].endswith(":") or merged[-1].endswith("：")) and len(merged[-1]) < 160:
            merged[-1] = f"{merged[-1]} {ln}"
        else:
            merged.append(ln)
    return merged


def deadline_in(lines):
    """(date, the sentence naming it): the first sentence that says a deadline and has a full date; for a range of dates the last."""
    for ln in lines:
        for sent in re.split(r"(?<=[.!?])\s+(?=[A-ZÀ-Ý])", ln):
            if not DEADLINE_WORDS.search(sent) or not DATE.search(sent) or NOT_A_DEADLINE.search(sent):
                continue
            days = [d for d in (parse_date(re.sub(r"\s+of\s+", " ", m.group(0))) for m in DATE.finditer(sent)) if d]
            if days:
                return max(days), sent
    return None, None


def content_els(pieces):
    """the article's own text (the part of the page after the title block, which holds tags and the countries it is about)."""
    return [el for el in pieces if "content" in (el.get("class") or [])]


def read_page(url, html):
    """the page's parts: title, the lines of its article, its tags, where it is from; None for a page that is not on a country site."""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer"]):
        t.decompose()
    node = s.select_one("div.node__content") or s.body or s
    page_text = clean(node.get_text(" ", strip=True)) or ""
    h1 = node.find("h1")
    name = clean(re.sub(r"\s*\?{3,}\+?\s*", " ", re.sub(r"\s+", " ", h1.get_text(" ", strip=True)))) if h1 else None
    host = host_of(url)
    site = next((k for k in SITES if host in {f"www.{n}.campusfrance.org" for n in ALIASES.get(k, {k})}), None)
    if not name or not site:
        return None, page_text
    top = s.select_one("article.node, div.node, article") or s
    pieces = [el for el in (node.select_one("div.introduction"), node.select_one("div.content")) if el]
    for el in pieces:  # what follows the article: recommended articles, related contents
        for h in el.find_all(["h2", "h3"]):
            if re.search(r"articles? recommand|actualit[ée]s? recommand|related content|sur le m[êe]me sujet|recommanded|recommended items|similar articles|"
                         r"follow (the|these) (key|main) steps|suivez les grandes|related topics|on the same topic", h.get_text(" ", strip=True), re.I):
                for sib in list(h.find_next_siblings()):
                    sib.decompose()
                h.decompose()
    intro = node.select_one("div.introduction")
    tags = clean(" ".join(x.get_text(" ", strip=True) for x in (intro.select(".field__item, .public-cible") if intro else []))) or ""
    upd = re.search(r"(?:Mise? à jour le|Mis à jour le|Publié le|Updated)\s*:?\s*[^.]{0,22}?\b(20\d\d)\b", page_text)
    path = re.sub(r"^https?://[^/]+/", "", url).rstrip("/")
    return {"s": s, "node": node, "name": name, "site": site, "pieces": pieces, "tags": tags, "page_text": page_text, "path": path,
            "ntype": next((c.replace("node--type-", "") for c in (top.get("class") or []) if c.startswith("node--type-")), ""),
            "lines": [ln for el in (content_els(pieces) or pieces) for ln in lines_of(el)], "year": int(upd.group(1)) if upd else 0,
            "lang": lang_of(url, page_text), "url": url}, page_text


def why_not(name, lines, lang, whole=True):
    """the reason a title and its text are not one scholarship programme, or None."""
    body = "\n".join(lines)
    if lang in SKIP_PREFIX:
        return f"not readable (a {lang} page; the programme is on the English or French page)"
    if RESULTS.search(name):
        return "not a scholarship page (results or recipients)"
    if GUIDE.search(name) or NEWS.search(name):
        return "not a scholarship page (a guide or list)"
    if lang not in ("fr", "en") or len(body) < 350:
        return "not a scholarship page (too little text to describe a programme)"
    if NOT_PROGRAMME_STUB.search(body[:600]) and len(body) < 700:
        return "not a scholarship page (an announcement without programme details)"
    if not (WHO.search(body) and (HOW.search(body) if whole else HOW.search(body) or VALUE.search(body))):
        return "not a scholarship page (no who it is for and how to apply)" if whole else "not a scholarship page (no who it is for and what it gives)"
    return None


def programme_sections(ctx):
    """the sections of an index page that are each one programme: a heading naming a scholarship and its own text."""
    out = []
    for el in ctx["pieces"]:
        if "content" not in (el.get("class") or []):
            continue
        for head, text in sections(None, levels=("h2",), within=el):
            head = re.sub(r"^\s*\d+\s*[.)-]\s*", "", head or "").strip()
            if not head or not PROG_HEAD.search(head) or NOT_PROG_HEAD.search(head) or len(text or "") < 250:
                continue
            ls = [clean(x) for x in (text or "").split("\n") if clean(x)]
            out.append((head, ls))
    return out if len(out) >= 3 else []


def make(ctx, name, lines, ref, whole):
    """the record for one programme: a page, or a section of an index page."""
    site, url = ctx["site"], ctx["url"]
    code, country = SITES[site]
    page_text, lang = ctx["page_text"], ctx["lang"]
    body = "\n".join(lines)
    sec = {}
    for head, text in ([x for el in ctx["pieces"] for x in sections(None, within=el)] if whole else []):
        if head and text and head.lower() not in sec:
            sec[head.lower()] = text
    elig = next((v for k, v in sec.items() if HEAD_ELIG.search(k)), None)
    how = next((v for k, v in sec.items() if HEAD_HOW.search(k)), None)
    description = (clean(" ".join(ln for ln in lines if not re.match(r"^(Étudiants?|Chercheurs?|Tout public|Bourse et Financement|Appels? à candidatures?)$", ln, re.I))[:700])
                   if lines else None)
    deadline, dsent = deadline_in(lines)
    cands = [ln for ln in lines if re.search(r"€|\beuros?\b|\bEUR\b", ln, re.I) and BENEFIT.search(ln) and not COST.search(ln) and len(ln) <= 400]
    line, lo, hi, cur = money_line(without_thresholds("\n".join(cands)), "EUR", dollar=None) if cands else (None, None, None, None)
    money = bool(lo or hi)
    who = f"{name}. {elig or ''} {description or ''}"
    everyone = bool(EVERYONE.search(body))
    found = [] if everyone else nationalities_in(who, "FR")
    nats = [] if everyone else (found or [code])
    levels_src = f"{name} {ctx['tags'] if whole else ''} {elig or ''} {description or ''}"
    levels = sorted(set(levels_in(levels_src)) - {"vocational", "language", "school"}) or sorted(set(levels_in(body)) - {"vocational", "language", "school"})
    category = category_of(f"{name} {description or ''}"[:400])
    if category == "apprenticeship" and not re.search(r"apprenti|alternance|apprentice", name, re.I):
        category = "scholarship"
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(body) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    lim = group_limit(name, f"{description or ''} {elig or ''}", words=GROUP_FR)
    ptype = "foundation" if re.search(r"foundation|fondation", name, re.I) else \
        "university" if re.search(r"universit|[ée]cole|\bens\b|sciences po|business school|institut|graduate school|polytech|\bidex\b", name, re.I) else "government"
    evidence = {k: v for k, v in {"name": name, "amount": line if money else None, "deadline": dsent if deadline else None}.items() if v}
    return record(
        SOURCE, ref, name=name, url=url, apply_url=url, source_url=url, sponsor=f"Embassy of France in {country} (Campus France)",
        provider_type=ptype, provider_country="FR", host_countries=["FR"], levels=levels,
        fields=sorted(set(fields_in(f"{name} {elig or ''}"))) or ["any"], domestic_only=False, intl_eligible=True, nationalities=nats,
        category=category, amount_min=lo, amount_max=hi, currency="EUR" if money else None, amount_period=period_in(line) if money else None,
        amount_note=(clean(line) or "")[:300] if money else None, deadline=deadline,
        deadlines=[{"date": deadline, "label": "Deadline"}] if deadline else [], application_mode="direct",
        requirements=requirements_in(body), description=description, eligibility=(elig or "")[:1500] or None, contact_emails=emails, language=lang,
        details={k: v for k, v in {"country_site": f"www.{site}.campusfrance.org", "listed_for": country, "page_type": ctx["ntype"] or None,
                                   "page_updated_year": ctx["year"] or None, "how_to_apply": (how or "")[:1500] or None, "restricted_to": lim,
                                   "open_to_everyone": True if everyone else None,
                                   "part_of_page": None if whole else ctx["name"]}.items() if v},
        evidence=evidence, review_state="auto_verified",
    )


def parse(url, html):
    """a page's programmes: [(record or None, reason)], and the page's text. A page is one programme, or an index with a
    section per programme (one record each, path#slug), or not a programme page (a reason)."""
    ctx, page_text = read_page(url, html)
    if not ctx:
        return [(None, "not a scholarship page (no title)")], page_text
    name, ref = ctx["name"], f"{ctx['site']}/{ctx['path']}"
    if "/agenda/" in url or ctx["ntype"] == "evenement":
        return [(None, "not a scholarship page (an event listing)")], page_text
    if ctx["ntype"] == "dossier":
        return [(None, "not a scholarship page (a guide or list)")], page_text
    if ctx["lang"] in SKIP_PREFIX or RESULTS.search(name):
        return [(None, why_not(name, ctx["lines"], ctx["lang"]))], page_text
    multi = programme_sections(ctx) if ctx["lang"] in ("fr", "en") else []
    if multi:
        out = []
        for head, ls in multi:
            r = why_not(head, ls, ctx["lang"], whole=False)
            out.append((None, f"section '{head[:50]}': {r}") if r else (make(ctx, head, ls, f"{ref}#{slugify(head)}", False), None))
        return out, page_text
    reason = why_not(name, ctx["lines"], ctx["lang"])
    return ([(None, reason)] if reason else [(make(ctx, name, ctx["lines"], ref, True), None)]), page_text


def convert(url, html):
    """(record, page_text) of a page that is one programme; (None, page_text) for any other, and for an index page (use parse)."""
    out, page_text = parse(url, html)
    return (out[0][0] if len(out) == 1 else None), page_text


def discover(f, site):
    """the scholarship pages of one country site: the sitemap's addresses (listed with http, and for India under the inde name)
    that name a scholarship, on https and on the site's own names."""
    base = f"https://www.{site}.campusfrance.org"
    names = ALIASES.get(site, {site})
    robots = f.get(f"{base}/robots.txt", cache=False)
    queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots) or [f"{base}/sitemap.xml"]
    seen, urls = set(), set()
    while queue:
        sm = re.sub(r"^http://", "https://", queue.pop(0).replace("&amp;", "&"))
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
            urls |= {re.sub(r"^http://", "https://", u) for u in locs if host_of(u) in {f"www.{n}.campusfrance.org" for n in names}
                     and PAGE.search(re.sub(r"^https?://[^/]+", "", u))}
    return sorted(urls)


STALE_YEAR = TODAY.year - 2           # a call naming this year or earlier in its title...
STALE_BEFORE = f"{TODAY.year - 1}-06-01"  # ...with no deadline, or one before this date, is an old call


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
    records, rejected = [], []
    for site in SITES:
        try:
            urls = discover(f, site)
        except (HTTPError, Blocked) as e:  # a site that is closed to us (403) is left alone
            rejected.append({"source_ref": site, "name": None, "problems": [f"site not read: {e}"]})
            continue
        print(f"{site}: {len(urls)} pages", flush=True)
        kept = []
        for url in urls[:limit] if limit else urls:
            ref = f"{site}/{re.sub(r'^https?://[^/]+/', '', url).rstrip('/')}"
            try:
                try:
                    html = f.get(url, redirects=False)
                except HTTPError as e:  # a redirect: one hop within the same site, never to another
                    if not (300 <= e.status < 400 and e.location and host_of(e.location) == host_of(url)):
                        raise
                    url = e.location
                    html = f.get(url, redirects=False)
            except (HTTPError, Blocked) as e:
                if getattr(e, "status", None) in (401, 403):
                    rejected.append({"source_ref": ref, "name": None, "problems": [f"{e}: site left alone"]})
                    break
                rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
                continue
            try:
                found, page_text = parse(url, html)
            except Exception as e:  # one page that can't be read is left out, not the end of the run
                rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
                continue
            for r, reason in found:
                if r is None:
                    rejected.append({"source_ref": ref, "name": None, "problems": [reason]})
                    continue
                bad = check(r, page_text)
                if bad:
                    rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad})
                else:
                    kept.append(r)
        # one record per programme per site: the latest edition, in English before French
        best = {}
        for r in kept:
            key = programme_key(r["name"])
            whole = not r["details"].get("part_of_page")
            r_year = edition_year(f"{r['name']} {r['details'].get('part_of_page') or ''}", r["url"] if whole else "")
            # the latest year its title or deadline names; a page that names none is evergreen: current
            dated = max(r_year, int((r.get("deadline") or "0")[:4])) or TODAY.year
            rank = (dated, whole, bool(r.get("deadline")), r["language"] == "en", len(r.get("eligibility") or "") + len(r.get("description") or ""))
            if key not in best or rank > best[key][0]:
                if key in best:
                    old = best[key][1]
                    rejected.append({"source_ref": old["source_ref"], "name": old["name"], "problems": [f"another edition of the same programme is kept ({r['source_ref']})"]})
                best[key] = (rank, r)
            else:
                rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": [f"another edition of the same programme is kept ({best[key][1]['source_ref']})"]})
        for _, r in best.values():
            # a one-off call from a past year ("2019 Call for ...", "... 2020/2021") whose deadline passed long ago is gone
            years = [int(y) for y in re.findall(r"\b(20[0-3]\d)\b", r["name"])]
            if years and max(years) <= STALE_YEAR and (not r.get("deadline") or r["deadline"] < STALE_BEFORE):
                rejected.append({"source_ref": r["source_ref"], "name": r["name"], "problems": [f"an old call (its title names {max(years)})"]})
                continue
            records.append(r)
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

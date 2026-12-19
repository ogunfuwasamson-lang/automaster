"""Shared pieces for the funding collectors (scripts/funding/src_*.py): a polite fetcher, normalisers, the record
shape, the checks every record must pass, and the data-file writer. README.md is the runbook.

Every collector reads official sources only, obeys robots.txt (wildcards included), waits between requests to the same
site, identifies itself plainly, and keeps the exact words each fact came from (record["evidence"]).
"""
import fcntl
import gzip
import hashlib
import io
import json
import os
import random
import re
import time
import unicodedata
import urllib.parse
from datetime import date, datetime, timezone

import requests
from bs4 import BeautifulSoup, Comment, NavigableString

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA = os.path.join(REPO, "data", "funding")  # committed: one gzipped JSON-lines file per source
CACHE = os.environ.get("FUNDING_CACHE", "/tmp/funding-cache")  # raw pages, never committed
UA = os.environ.get("FUNDING_UA", "scholarship-research-crawler/0.1")
TODAY = date.today()
NOW = datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class Blocked(Exception):
    """robots.txt says no: the page is skipped, never fetched."""


class HTTPError(Exception):
    def __init__(self, url, status, location=None):
        super().__init__(f"{status} {url}" + (f" -> {location}" if location else ""))
        self.url, self.status, self.location = url, status, location


# ---------- robots.txt, with the wildcard rules Python's robotparser ignores ----------

class Robots:
    def __init__(self, text):
        groups, agents, rules = [], [], []
        for raw in text.splitlines():
            line = raw.split("#", 1)[0].strip()
            if ":" not in line:
                continue
            k, v = (x.strip() for x in line.split(":", 1))
            k = k.lower()
            if k == "user-agent":
                if rules:
                    groups.append((agents, rules))
                    agents, rules = [], []
                agents.append(v.lower())
            elif k in ("allow", "disallow") and agents:
                rules.append((k == "allow", v))
        if agents:
            groups.append((agents, rules))
        mine = UA.split("/")[0].lower()
        pick = [r for a, r in groups if any(x != "*" and x in mine for x in a)] or [r for a, r in groups if "*" in a]
        self.rules = [rule for rs in pick for rule in rs if rule[1] or not rule[0]]

    @staticmethod
    def _rx(path):
        end = path.endswith("$")
        body = re.escape(path[:-1] if end else path).replace(r"\*", ".*")
        return re.compile("^" + body + ("$" if end else ""))

    def allowed(self, url):
        p = urllib.parse.urlsplit(url)
        target = (p.path or "/") + (("?" + p.query) if p.query else "")
        best, verdict = -1, True
        for allow, path in self.rules:
            if not path:  # "Disallow:" with nothing allows everything
                continue
            if self._rx(path).match(target) and len(path) > best:
                best, verdict = len(path), allow
        return verdict


class Fetcher:
    """GET with robots.txt, a pause between requests to the same site, retries, and an on-disk cache."""

    def __init__(self, delay=1.5, timeout=40):
        self.s = requests.Session()
        self.s.headers.update({"User-Agent": UA, "Accept-Language": "en;q=1, *;q=0.5"})
        self.delay, self.timeout = delay, timeout
        self.last, self.robots = {}, {}
        self.fetched = 0

    def allowed(self, url):
        p = urllib.parse.urlsplit(url)
        base = f"{p.scheme}://{p.netloc}"
        if base not in self.robots:
            try:
                r = self.s.get(base + "/robots.txt", timeout=self.timeout)
                self.robots[base] = Robots(r.text if r.status_code == 200 else "")
            except requests.RequestException:
                self.robots[base] = Robots("")
        return self.robots[base].allowed(url)

    def _path(self, url):
        k = hashlib.sha256(url.encode()).hexdigest()
        return os.path.join(CACHE, k[:2], k)

    def get(self, url, binary=False, cache=True, headers=None, redirects=True):
        """redirects=False: a redirect comes back as HTTPError with its location instead of being followed, so the caller
        can check where it leads (another site has its own robots.txt)."""
        path = self._path(url)
        if cache and os.path.exists(path):
            raw = open(path, "rb").read()
            return raw if binary else raw.decode("utf-8", errors="replace")
        if not self.allowed(url):
            raise Blocked(url)
        host = urllib.parse.urlsplit(url).netloc
        for attempt in range(5):
            wait = self.last.get(host, 0) + self.delay - time.time()
            if wait > 0:
                time.sleep(wait)
            try:
                r = self.s.get(url, timeout=self.timeout, headers=headers, allow_redirects=redirects)
            except requests.RequestException:
                self.last[host] = time.time()
                time.sleep(3 * (attempt + 1))
                continue
            self.last[host] = time.time()
            if r.status_code in (429, 502, 503, 504):
                time.sleep(int(r.headers.get("Retry-After", "0") or 0) or 10 * (attempt + 1))
                continue
            if not redirects and 300 <= r.status_code < 400:
                raise HTTPError(url, r.status_code, urllib.parse.urljoin(url, r.headers.get("Location", "")))
            if r.status_code >= 400:
                raise HTTPError(url, r.status_code)
            self.fetched += 1
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as f:
                f.write(r.content)
            if binary:
                return r.content
            enc = r.encoding if r.encoding and r.encoding.lower() != "iso-8859-1" else (r.apparent_encoding or "utf-8")
            return r.content.decode(enc, errors="replace")
        raise HTTPError(url, 0)


# ---------- text ----------

def clean(s):
    if s is None:
        return None
    s = unicodedata.normalize("NFC", str(s)).replace(" ", " ")
    s = re.sub(r"[ \t\r\f\v]+", " ", s)
    s = re.sub(r"\s*\n\s*", "\n", s).strip()
    return s or None


def html_text(html, sep=" "):
    if not html:
        return None
    soup = BeautifulSoup(html, "lxml")
    for t in soup(["script", "style", "noscript"]):
        t.decompose()
    return clean(soup.get_text(sep, strip=True))


_BLOCKS = {"p", "li", "div", "dd", "dt", "td", "th", "tr", "br", "ul", "ol", "dl", "table", "section", "article", "blockquote", "header",
           "footer", "aside", "main", "form", "fieldset", "figure", "figcaption", "pre", "hr", "h1", "h5", "h6"}


def _walk(el, levels):
    for c in el.children:
        if isinstance(c, Comment):
            continue
        if isinstance(c, NavigableString):
            yield "text", str(c)
        elif c.name in ("script", "style", "noscript", "template"):
            continue
        elif c.name in levels:
            yield "head", c.get_text(" ", strip=True)
        else:
            block = c.name in _BLOCKS
            if block:
                yield "break", None
            yield from _walk(c, levels)
            if block:
                yield "break", None


def sections(soup, levels=("h2", "h3", "h4"), within=None):
    """a page's text by heading: [(heading, text)], in page order, every word kept, one line per block."""
    out, head, lines, line = [], None, [], []

    def end_line():
        t = clean("".join(line))  # inline pieces join as a browser shows them ("£1,<b>712</b>" is £1,712); their own spaces stay
        if t:
            lines.append(t)
        line.clear()

    for kind, val in _walk(within or soup, set(levels)):
        if kind == "text":
            line.append(val)
        elif kind == "break":
            end_line()
        else:
            end_line()
            if head is not None or lines:
                out.append((head, clean("\n".join(lines))))
            head, lines[:] = clean(val), []
    end_line()
    if head is not None or lines:
        out.append((head, clean("\n".join(lines))))
    return out


def norm_for_match(s):
    return re.sub(r"\W+", " ", unicodedata.normalize("NFKD", s or "").lower()).strip()


def on_page(quote, page_text):
    """the check behind every fact: its quote must appear in the page the record was read from. letters and digits are
    compared in order, spacing and punctuation ignored (how a page's inline pieces are joined differs between readers)."""
    q, p = norm_for_match(quote).replace(" ", ""), norm_for_match(page_text).replace(" ", "")
    return bool(q) and q in p


def slugify(s, n=70):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:n].strip("-") or "award"


def sha(s):
    return hashlib.sha256((s or "").encode()).hexdigest()


# ---------- countries ----------

COUNTRIES = json.load(open(os.path.join(HERE, "countries.json"), encoding="utf-8"))
_NAME = {}
for _iso, _c in COUNTRIES.items():
    for _n in _c["names"] + ([_c["demonym"]] if _c.get("demonym") else []):
        _NAME.setdefault(norm_for_match(_n), _iso)


def iso(name):
    """'Nigeria', 'Nigerian', 'United States of America' -> 'NG', 'NG', 'US'; None when unknown."""
    if not name:
        return None
    k = norm_for_match(name)
    if len(k) == 2 and k.upper() in COUNTRIES:
        return k.upper()
    if k in _NAME:
        return _NAME[k]
    k2 = norm_for_match(re.sub(r"\([^)]*\)", " ", re.sub(r"^\s*the\s+", "", name, flags=re.I)))  # "The Federated States of Micronesia", "Macao (CN)"
    return _NAME.get(k2)


def country_name(code):
    return (COUNTRIES.get(code or "") or {}).get("name")


REGIONS = {
    "africa": ["DZ", "AO", "BJ", "BW", "BF", "BI", "CV", "CM", "CF", "TD", "KM", "CG", "CD", "CI", "DJ", "EG", "GQ", "ER", "SZ", "ET", "GA", "GM", "GH", "GN",
               "GW", "KE", "LS", "LR", "LY", "MG", "MW", "ML", "MR", "MU", "MA", "MZ", "NA", "NE", "NG", "RW", "ST", "SN", "SC", "SL", "SO", "ZA", "SS", "SD", "TZ",
               "TG", "TN", "UG", "ZM", "ZW"],
    "eu": ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI",
           "ES", "SE"],
}


# ---------- money ----------

# approximate rates to US dollars, for sorting and the "about $X a year" line only; the record keeps the source's
# own amount and currency. refreshed by hand when a collector run starts (date below).
FX_DATE = "2026-12-01"
FX = {"USD": 1, "EUR": 1.08, "GBP": 1.27, "AUD": 0.66, "CAD": 0.73, "NZD": 0.6, "CHF": 1.13, "JPY": 0.0067, "CNY": 0.14, "KRW": 0.00073,
      "SGD": 0.75, "HKD": 0.128, "SEK": 0.095, "NOK": 0.093, "DKK": 0.145, "PLN": 0.25, "CZK": 0.043, "HUF": 0.0027, "INR": 0.012, "NGN": 0.00065,
      "GHS": 0.068, "KES": 0.0078, "ZAR": 0.055, "EGP": 0.02, "TRY": 0.029, "AED": 0.27, "SAR": 0.27, "QAR": 0.27, "MYR": 0.22, "THB": 0.029,
      "TWD": 0.031, "BRL": 0.18, "MXN": 0.055, "RUB": 0.011, "ILS": 0.27, "ISK": 0.0072, "RON": 0.22, "BGN": 0.55, "XOF": 0.0016, "XAF": 0.0016}
SYMBOL = {"$": "USD", "US$": "USD", "A$": "AUD", "AU$": "AUD", "AUD$": "AUD", "C$": "CAD", "CA$": "CAD", "NZ$": "NZD", "€": "EUR", "£": "GBP",
          "¥": "JPY", "₦": "NGN", "₹": "INR", "₩": "KRW", "CHF": "CHF", "Fr.": "CHF", "R": "ZAR", "GH₵": "GHS", "KSh": "KES", "S$": "SGD", "HK$": "HKD"}
_AMT = re.compile(r"(?P<cur>US\$|A\$|AU\$|AUD\$|C\$|CA\$|NZ\$|S\$|HK\$|GH₵|KSh|[$€£¥₦₹₩]|\b[A-Z]{3}\b)?\s?(?P<num>\d{1,3}(?:[,\s.]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s?(?P<k>k|K|million|m\b)?\s?(?P<cur2>\b[A-Z]{3}\b|€)?")


def to_number(s):
    s = s.strip()
    if re.fullmatch(r"\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?", s):  # 10.000,50 or 10 000
        s = s.replace(".", "").replace(" ", "").replace(",", ".")
    else:
        s = s.replace(",", "").replace(" ", "")
    try:
        return float(s)
    except ValueError:
        return None


# currencies written as words after the number ("992 euros a month", "1.300 Euro monatlich", "500 000 yens")
_WORD_CUR = [(r"(?:us-dollars?|us dollars?|u\.s\. dollars?)\b", "USD"), (r"(?:euros?|euro)\b", "EUR"), (r"(?:canadian dollars?|dollars? canadiens?)\b", "CAD"), (r"(?:australian dollars?)\b", "AUD"),
             (r"(?:us dollars?|u\.s\. dollars?|dollars? am[ée]ricains?)\b", "USD"), (r"(?:swiss francs?|francs? suisses?|schweizer franken)\b", "CHF"),
             (r"(?:pounds? sterling|pounds?|livres? sterling)\b", "GBP"), (r"(?:japanese )?yens?\b", "JPY"), (r"(?:yuan|rmb|renminbi)\b", "CNY"),
             (r"(?:korean )?won\b", "KRW"), (r"(?:naira)\b", "NGN"), (r"(?:danish kroner|kroner|danske kroner)\b", "DKK"),
             (r"(?:norwegian kroner|norske kroner)\b", "NOK"), (r"(?:swedish kronor|kronor)\b", "SEK")]


def _words_to_codes(text):
    for rx, code in _WORD_CUR:
        text = re.sub(r"(\d)\s*" + rx, r"\1 " + code, text, flags=re.I)
    return text


def parse_money(text, default_currency=None, dollar="USD"):
    """the amounts in a line: (min, max, currency), or (None, None, None). dollar: what a bare "$" means where the
    source is not American (CAD on a Canadian page); None when it can't be told, and then such amounts are left out."""
    if not text:
        return None, None, None
    text = _words_to_codes(re.sub(r"https?://\S+|www\.\S+|\S+@\S+", " ", text))  # numbers in links and addresses aren't money
    vals, cur = [], None
    for m in _AMT.finditer(text):
        c = m.group("cur") or m.group("cur2")
        if c == "$":
            if not dollar:
                continue
            c = dollar
        c = SYMBOL.get(c, c) if c else None
        if c and c not in FX:
            c = None
        n = to_number(m.group("num"))
        if n is None:
            continue
        if m.group("k") in ("k", "K"):
            n *= 1000
        elif m.group("k") in ("million", "m"):
            n *= 1_000_000
        if c or (default_currency and n >= 100):
            if n < 50 and not m.group("k"):  # percentages, counts, years of study
                continue
            if 1900 <= n <= 2100 and not c:  # a year, not money
                continue
            if n > 2_000_000:  # a fund's total or a budget, never one student's award
                continue
            vals.append(n)
            cur = cur or c
    if not vals:
        return None, None, None
    return min(vals), max(vals), (cur or default_currency)


def french_amounts(text):
    """French-style amounts in the form money_line reads: "2 000 $" -> "$2000", "1 000 - 2 500$" -> "1000 - $2500"
    (spaces, including no-break spaces, between digit groups dropped; the dollar sign moved in front)."""
    t = re.sub(r"(?<=\d)[ \u00a0\u202f](?=\d{3}\b)", "", text or "")
    return re.sub(r"(\d[\d,.]*)\s*\$", r"$\1", t)


def money_line(text, default_currency=None, dollar="USD"):
    """the first line of a text that states an amount, with the amount: (line, min, max, currency). a long line naming
    several amounts is ambiguous (a salary next to a fund's total, a range of other things) and gives no amount."""
    for line in (text or "").split("\n"):
        if not re.search(r"\d", line):
            continue
        lo, hi, cur = parse_money(line, default_currency, dollar)
        if lo is None:
            continue
        amounts = {round(v) for v in (lo, hi)}
        if len(line) > 220 and hi > 4 * lo:
            return line, None, None, None
        return line, lo, hi, cur
    return None, None, None, None


PER_YEAR = {"per_year": 1, "per_semester": 2, "per_month": 12, "per_week": 52, "total": 1, "one_off": 1}
PERIODS = [("per_month", r"\b(a|per|each|every) month\b|\bmonthly\b|/\s?month|\bp\.?\s?m\.?\b|pro monat|monatlich|par mois|mensuel"),
           ("per_semester", r"\b(a|per|each) (semester|term)\b|pro semester|par semestre"),
           ("per_week", r"\b(a|per|each) week\b|\bweekly\b|/\s?week|pro woche|par semaine"),
           ("per_year", r"\b(a|per|each|every) (year|annum|academic year)\b|\bannual(ly)?\b|/\s?year|\bp\.?\s?a\.?\b|pro jahr|j[äa]hrlich|par an\b|annuel"),
           ("one_off", r"\bone[- ](off|time)\b|\bsingle payment\b|\blump sum\b|einmalig"),
           ("total", r"\b(in total|total of|totall?ing)\b|insgesamt|au total")]


def period_in(text):
    """how often an amount is paid, from the words around it; None when it doesn't say."""
    t = (text or "").lower()
    for k, rx in PERIODS:
        if re.search(rx, t):
            return k
    return None


def usd_per_year(amount, currency, period):
    if amount is None or not currency or currency not in FX:
        return None
    return int(round(amount * FX[currency] * PER_YEAR.get(period or "one_off", 1)))


# ---------- dates ----------

MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august", "september", "october",
                                      "november", "december"], 1)}
MONTHS.update({m[:3]: i for m, i in list(MONTHS.items())})
MONTHS["sept"] = 9
MONTHS.update({m: i for i, ms in enumerate([["januar", "janvier", "jänner"], ["februar", "février", "fevrier"], ["märz", "maerz", "mars"], ["avril"],
                                            ["mai"], ["juni", "juin"], ["juli", "juillet"], ["août", "aout"], ["septembre"], ["oktober", "octobre"],
                                            ["novembre"], ["dezember", "décembre", "decembre"]], 1) for m in ms})


def parse_date(text, month_first=False):
    """a full date only (day, month and year), as YYYY-MM-DD; None for anything vaguer. never guesses a year.
    month_first: numeric dates are written month/day/year (American sites)."""
    if not text:
        return None
    t = text.strip()
    m = re.search(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b", t)
    if m:
        y, mo, d = map(int, m.groups())
    else:
        m = re.search(r"\b(\d{1,2})(?:st|nd|rd|th|er|\.)?\s+([^\W\d_]{3,9})\.?,?\s+(20\d{2})\b", t)
        if m and MONTHS.get(m.group(2).lower()):
            d, mo, y = int(m.group(1)), MONTHS.get(m.group(2).lower()), int(m.group(3))
        else:
            m = re.search(r"\b([^\W\d_]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b", t)
            if m:
                mo, d, y = MONTHS.get(m.group(1).lower()), int(m.group(2)), int(m.group(3))
            else:
                m = re.search(r"\b(\d{1,2})[./](\d{1,2})[./](20\d{2})\b", t)  # day first, as in most of the world
                if not m:
                    return None
                d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
                if month_first:
                    d, mo = mo, d
    try:
        return date(y, mo, d).isoformat() if mo else None
    except (TypeError, ValueError):
        return None


def status_for(deadline, rolling=False, opens_on=None):
    if rolling:
        return "rolling"
    if opens_on and opens_on > TODAY.isoformat():
        return "upcoming"
    if not deadline:
        return "unknown"
    return "open" if deadline >= TODAY.isoformat() else "closed"


# ---------- levels and fields ----------

LEVELS = [
    ("phd", r"\b(ph\.?d|doctor(al|ate)?|hdr|higher degree by research|research (degree|student)|dphil|promotions(studium|vorhaben|stipendi\w*|programm\w*|kolleg\w*)|promovier\w*|doktorand\w*|doctorat\w*)\b"),
    ("postdoc", r"\b(post-?doc(toral)?|postdoktorand\w*|promovierte)\b"),
    ("master", r"\b(master'?s?|msc|mba|postgraduate|graduate (students?|study|studies|programmes?|programs?|coursework|degrees?|school|level)|llm|meng|masterstudi\w*|aufbaustudi\w*)\b"),
    ("bachelor", r"\b(bachelor'?s?|undergraduates?|first degree|licence|honours|freshm[ae]n|sophomores?|(junior|senior) (standing|year|class)|"
                 r"juniors? (or|and) seniors?|incoming first[- ]year|first[- ]year students?|associate degree|community college transfer)\b"),
    ("vocational", r"\b(vocational|vet\b|tafe|apprentice|diploma|certificate (i|ii|iii|iv)|trade)\b"),
    ("language", r"\b(english language|elicos|language course|foundation year|pathway)\b"),
    ("school", r"\b(secondary school|high school|year 1[0-2])\b"),
]


def levels_in(text):
    t = (text or "").lower()
    return [k for k, rx in LEVELS if re.search(rx, t)]


# ISCED-F 2013 broad fields, matched as whole words (4 dec 2026 review: "dent" in "students" and "design" in "designed"
# had tagged unrelated awards)
FIELDS = {
    "education": r"\b(teach(er|ers|ing)|college of education|school of education|faculty of education|education (majors?|students?|programs?|degree)|"
                 r"special education|early childhood|elementary education|secondary education|educational leadership|pedagog\w*)\b",
    "arts_humanities": r"\b(fine arts?|visual arts?|performing arts?|art history|studio art|arts? (majors?|students?)|humanities|history|philosophy|"
                       r"literatures?|english (majors?|literature)|modern languages|foreign languages|music|theat(re|er)|dance|design|theolog\w*|"
                       r"religio(n|us studies)|architecture|classics|linguistics|film|creative writing|journalism and media)\b",
    "social_sciences": r"\b(social sciences?|economics|psycholog\w*|political science|politics|sociolog\w*|journalism|communications?|"
                       r"international relations|anthropolog\w*|geograph\w*|criminal justice|criminology|public policy|public administration)\b",
    "business_law": r"\b(business|management|commerce|accounting|accountancy|finance|marketing|law|legal studies|mba|entrepreneurship|economics and business)\b",
    "natural_sciences": r"(?<!computer )(?<!political )(?<!social )\b(sciences?|physics|chemistry|biolog\w*|mathemat\w*|statistics|environmental|"
                        r"geolog\w*|earth sciences?|astronomy|ecology|marine)\b",
    "ict": r"\b(ict|information technology|computer science|computing|computer engineering|software|data science|cyber\w*|artificial intelligence|"
           r"informatics|information systems)\b",
    "engineering": r"\b(engineering|engineers?|manufacturing|construction|engineering technology|mechatronics)\b",
    "agriculture": r"\b(agricultur\w*|forestry|fisher(y|ies)|veterinar\w*|animal science|food science|horticultur\w*|agronom\w*|aquaculture)\b",
    "health": r"\b(health|medic(al|ine)|nursing|nurses?|pharmac\w*|dental|dentistry|midwif\w*|physiotherapy|physical therapy|occupational therapy|"
              r"clinical|pre-?med|kinesiology|radiolog\w*|respiratory therapy|sonography|optometry|biomedical)\b",
    "services": r"\b(hospitality|tourism|sports? management|transportation|social work|culinary|aviation|fire science|law enforcement|logistics)\b",
}


def fields_in(text):
    t = (text or "").lower()
    return [k for k, rx in FIELDS.items() if re.search(rx, t)]


# ---------- what kind of award, and what it asks for ----------

_CATEGORY = [  # first match wins; English, German, French and Spanish words
    ("loan", r"\b(loans?|darlehen|kredit|prêts?|pr[ée]stamos?)\b"),
    ("apprenticeship", r"\b(apprenticeships?|ausbildung|apprentissage|alternance|lehrstelle)\b"),
    ("fee_waiver", r"\b(fee waivers?|application fee|waiver)\b"),
    ("tuition_discount", r"\b(discount|concession|fee (reduction|remission)|tuition (fee )?(reduction|remission|waiver)|% off|per ?cent (off|discount)|"
                         r"rabatt|ermäßigung|réduction|exonération|exon[ée]ration des frais)\b"),
    ("assistantship", r"\b(assistantships?|teaching assistant|research assistant|lektorat)\b"),
    ("studentship", r"\bstudentships?\b"),
    ("fellowship", r"\b(fellowships?|fellows?)\b"),
    ("research_grant", r"\b(research grants?|forschungsstipendi\w*|forschungsaufenthalt\w*|bourses? de recherche)\b"),
    ("travel_grant", r"\b(travel grants?|travel awards?|reisekosten\w*|mobility grants?)\b"),
    ("bursary", r"\bbursar(y|ies)\b"),
    ("prize", r"\b(prizes?|awards? for (excellence|outstanding)|medal|preis(e)?|prix)\b"),
    ("work_study", r"\bwork[- ]study\b"),
    ("grant", r"\b(grants?|beihilfe|zuschuss|zuschüsse|allocations?)\b"),
]


def category_of(text, default="scholarship"):
    t = (text or "").lower()
    if re.search(r"\b(scholarships?|stipendi\w*|bourses?|becas?)\b", t):
        for k in ("loan", "apprenticeship", "fee_waiver", "tuition_discount", "assistantship", "studentship", "fellowship", "research_grant"):
            if re.search(dict(_CATEGORY)[k], t) and not (k == "fellowship" and "scholarship" in t):
                return k
        return "scholarship"
    for k, rx in _CATEGORY:
        if re.search(rx, t):
            return k
    return default


_WORDNUM = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
TESTS = ["IELTS", "TOEFL", "PTE", "Duolingo", "Cambridge", "TestDaF", "DSH", "Goethe", "telc", "DELF", "DALF", "TCF", "TEF", "JLPT", "HSK", "TOPIK",
         "DELE", "GRE", "GMAT", "SAT", "ACT", "LSAT", "MCAT", "UKCAT", "UCAT"]


def requirements_in(text):
    """the requirements a page states in a form a program can match on: {ielts_min, toefl_min, gpa_min, age_max, work_years_min, tests}."""
    t = text or ""
    out = {}
    m = re.search(r"IELTS[^.\d]{0,60}?(\d(?:\.\d)?)\b", t)
    if m and 4 <= float(m.group(1)) <= 9:
        out["ielts_min"] = float(m.group(1))
    m = re.search(r"TOEFL[^.\d]{0,60}?(\d{2,3})\b", t)
    if m and 40 <= int(m.group(1)) <= 120:
        out["toefl_min"] = int(m.group(1))
    m = re.search(r"\b(?:GPA|grade point average|CGPA)\b[^.\d]{0,40}?(\d\.\d{1,2})\b", t, re.I) or \
        re.search(r"\b(\d\.\d{1,2})\+?\s*(?:or (?:higher|above|better)\s*)?(?:cumulative |overall |minimum |unweighted |weighted )?(?:GPA|grade point average)\b", t, re.I)
    if m and 1.0 <= float(m.group(1)) <= 5.0:
        out["gpa_min"] = float(m.group(1))
    m = re.search(r"\b(?:under(?: the age of)?|younger than|not (?:be )?older than|maximum age (?:of|is)|up to the age of|aged? (?:up to|under)|no older than|"
                  r"must not have reached the age of|unter|jünger als|moins de)\s*(\d{2})\b", t, re.I)
    if m and 16 <= int(m.group(1)) <= 70:
        out["age_max"] = int(m.group(1))
    m = re.search(r"\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\+?\s*(?:\(\d+\)\s*)?years?'? (?:of )?(?:full[- ]time )?(?:relevant )?"
                  r"(?:professional|work|working|employment) experience", t, re.I)
    if m:
        n = m.group(1).lower()
        out["work_years_min"] = int(n) if n.isdigit() else _WORDNUM[n]
    tests = [x for x in TESTS if re.search(r"\b" + re.escape(x) + r"\b", t)]
    if tests:
        out["tests"] = tests
    return out


# who may apply, from the words: citizens and residents only, or international students too
_HOME = {
    "AU": r"australian citizens?|australian permanent residents?|new zealand citizens?|humanitarian visa|permanent humanitarian|domestic students? only|"
          r"must be (a |an )?domestic student",
    "US": r"u\.?s\.? citizens?(hip)?|united states citizens?(hip)?|citizens? of the united states|permanent residents?|green card|daca|fafsa|"
          r"eligible non-?citizens?|resident of the state|state residents? only|in-state residen",
    "CA": r"canadian citizens?|citizens? of canada|permanent residents? of canada|canadian permanent residents?|protected persons?|landed immigrants?",
    "GB": r"home fee status|home (fee )?students? only|uk nationals?|settled status|pre-settled status|ordinarily resident in the uk|uk residents? only",
    "NZ": r"new zealand citizens?|new zealand permanent residents?|nz citizens?|domestic students? only",
    "IE": r"eu/eea students? only|irish citizens?",
    "DE": r"deutsche staatsangehörigkeit|deutsche staatsbürger|bildungsinländer",
    "FR": r"nationalité française|french (citizens?|nationals?|nationality)|living in france|resid(ent|ing) in france",
}
_INTL = re.compile(r"\b(international (students?|applicants?|candidates?|undergraduates?|postgraduates?|graduate students?)|overseas students?|"
                   r"study permit|student visa holders?|f-?1 (visa|status|students?)|non-?resident aliens?|open to all nationalities|"
                   r"students? from (any|all) countr(y|ies)|ausländische studierende|étudiants? étrangers?)\b", re.I)
# words that shut international students out. "International students are not eligible" names them too, so these come out
# before looking for words that let them in. "Not eligible for federal aid" is about other money, not the award, and
# "international students who are not eligible for ..." describes who may apply: neither counts.
_WHO = (r"(international( (and|or) [\w/-]+)? (students?|applicants?|candidates?|undergraduates?|postgraduates?|graduate students?)|overseas students?|"
        r"students? on (a )?(student )?visas?|student visa holders?|non-?resident aliens?|f-?1 (visa holders?|students?)|study permit holders?|"
        r"international student (and|&) scholar services)")
_OTHER_AID = r"(?!\s+(for|to (receive|complete|file|apply for))\s+(the\s+)?(federal|state|title iv|pell|government|fafsa|financial aid|student aid|u\.?s\.? ))"
NOT_INTL = re.compile(
    rf"\b({_WHO}\)?,? (are|is) (currently |also |therefore )?(not (eligible|able to apply|permitted|allowed|considered|qualified)|ineligible|excluded){_OTHER_AID}"
    rf"|{_WHO}\)?,? (may|can|do|does|will) not (apply|qualify|be (eligible|considered)){_OTHER_AID}"
    rf"|{_WHO}\)?,? (cannot|can't|can not) (apply|qualify|be considered)"
    rf"|not (open|available|eligible|offered) (to|for) (\w+ ){{0,2}}{_WHO}"
    rf"|(excluding|except( for)?|with the exception of|exclud(es|ed)) (\w+ ){{0,2}}{_WHO})\b", re.I)


def intl_in(text, said=_INTL):
    """(lets international students in, shuts them out) from a page's words. A sentence that shuts them out names them
    too ("students on a study permit (i.e., international students) are not eligible"): it isn't read as letting them in."""
    parts = re.split(r"(?<=[.!?;])\s+|\n+", text or "")
    shut = [p for p in parts if NOT_INTL.search(p)]
    return bool(said.search(" ".join(p for p in parts if not NOT_INTL.search(p)))), bool(shut)


def audience(text, country):
    """(domestic_only, intl_eligible) from what a page says, or (None, None) when it doesn't say either way (or says both)."""
    t = text or ""
    intl, shut = intl_in(t)
    home = bool(_HOME.get(country) and re.search(_HOME[country], t, re.I))
    if intl and shut:
        return None, None
    if intl:
        return False, True
    if home or shut:
        return True, False
    return None, None


# ---------- who an award is limited to, from its own words ----------

GROUP_WORDS = re.compile(r"\b(care leavers?|care[- ]experienced|estranged|asylum seekers?|refugees?|sanctuary scholars?|women(?!['’]s)|female|black|"
                         r"disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
# "meet at least one of the following": a group is one way in, not the only one
_ALTERNATIVES = re.compile(r"\b((at least|any) one of the following|one or more of the following|(meet|satisfy|fulfil) one of the following|"
                           r"any of the following|widening participation (criteria|background|eligibility)|(priority|equity) groups?|"
                           r"circumstance(?:s|\(s\)|/s)?\s+(?:that|which)\s+(?:impacts?|affects?)|one of these|be either)\b", re.I)
_NOT_A_LIMIT = re.compile(r"\b(prefer\w*|priority|encouraged|especially|particularly welcome|access requirements|reasonable adjustments?|"
                          r"please contact|if you have a disability|disability (service|advisory|support|team)|support (for|available)|"
                          r"part[- ]time|exceptional circumstances|special consideration|hold (their|the) scholarship|excluding|encourag\w*|"
                          r"carer responsibilit\w*|career (breaks?|interruptions?)|admissions? schemes?|includes?|"
                          r"disability (field|sector|studies|services)|may (also )?be considered|(?:men|boys) and (?:women|girls)|(?:women|girls) and (?:men|boys))\b", re.I)


_THRESHOLD = re.compile(r"\b(?:household |family |annual |residual |parental )?incomes?\b[^.;£$€]{0,40}?[£$€]\s?\d[\d,.]*\s*k?\b"
                        r"(?:\s*(?:and|to|-|–)\s*[£$€]?\s?\d[\d,.]*\s*k?\b)?", re.I)


def without_thresholds(text):
    """money text without the income limits in it, so a limit isn't read as the award's value ("£1,700 a year if your
    household income is less than £20,000" -> "£1,700 a year if your")."""
    return _THRESHOLD.sub(" ", text or "")


def own_text(el):
    """an element's own words, without the lists, paragraphs and blocks nested in it: the line of a list item that
    introduces a sub-list ("and one or more of the following:"), which a reader taking only innermost items would lose."""
    parts = []
    for c in el.contents:
        if getattr(c, "name", None) in ("ul", "ol", "p", "div", "li", "table"):
            continue
        parts.append(c.get_text(" ", strip=True) if hasattr(c, "get_text") else str(c))
    return clean(" ".join(parts)) or ""


def group_limit(name, text, words=GROUP_WORDS):
    """the words that limit an award to a group (women, care leavers, Black students...), or None. A preference, a
    contact line and one of several ways to qualify are not limits."""
    if words.search(name or ""):
        return f"{name} (who it's for, from its name)"
    if _ALTERNATIVES.search(text or ""):
        return None
    for s in re.split(r"(?<=[.;])\s+", text or ""):
        if s.count(")") > s.count("("):  # the tail of a bracketed list of examples ("(e.g. disabilities, carer responsibilities)")
            continue
        if words.search(s) and not _NOT_A_LIMIT.search(s):
            return clean(s)[:300]
    return None


_PLACE = r"(?:the\s+)?[A-Z][\w'’.-]+(?:\s+[A-Z][\w'’.-]+){0,3}"
_FROM_PLACES = re.compile(rf"\b(?:students?|applicants?|candidates?|nationals?|citizens?|scholars?|graduates?)\s+(?:from|of|domiciled in|(?:who are )?resident in)\s+"
                          rf"({_PLACE}(?:\s*,\s*{_PLACE})*(?:\s*,?\s+(?:and|or)\s+{_PLACE})?)")
_DEMONYM = re.compile(r"\b(?:(?:to|for)\s+([A-Z][a-z]+)\s+(?i:students?|nationals?|citizens?|applicants?|graduates?|candidates?)|"
                      r"([A-Z][a-z]+)\s+(?i:nationals?|citizens?))\b")  # "Scholarship for Bulgarian Nationals" as well


def _country(place):
    """'Jordan', 'the United States', or a country followed by other capitalised words ('Jordan The Bseisu') -> its code."""
    words = re.sub(r"^the\s+", "", place.strip(), flags=re.I).split()
    for n in range(len(words), 0, -1):
        c = iso(" ".join(words[:n]))
        if c:
            return c
    return None


_HOST_NAMES = {"GB": r"\bUK\b|United Kingdom|British|England|English|Scotland|Scottish|Wales|Welsh|Northern Ireland|\bhome (fee )?(status|students?)",
               "AU": r"Australian?|New Zealand|\bdomestic\b", "NZ": r"New Zealand|\bNZ\b|Australian?|\bdomestic\b",
               "CA": r"Canadian?|Canada|\bdomestic\b", "US": r"\bU\.?S\.?\b|United States|American|\bdomestic\b",
               "IE": r"Irish|Ireland|\bEU\b|European Union", "FR": r"French|France", "DE": r"German|Germany"}


def nationalities_in(text, host=None):
    """the countries an award is limited to by its own words ("students from Palestine, Syria, Lebanon and Jordan",
    "German nationals"). A sentence that also names the host country is about home students and adds nothing, and so does
    a preference."""
    out = set()
    for sentence in re.split(r"(?<=[.;:!?])\s+", text or ""):
        if re.search(r"\b(prefer\w*|priority)\b", sentence, re.I):
            continue
        found = set()
        for m in _FROM_PLACES.finditer(sentence):
            codes = [_country(p) for p in re.split(r"\s*,\s*|\s+(?:and|or)\s+", m.group(1)) if p.strip()]
            if codes and all(codes):
                found.update(codes)
        for m in _DEMONYM.finditer(sentence):
            c = iso(m.group(1) or m.group(2))
            if c:
                found.add(c)
        if host and (host in found or (found and re.search(_HOST_NAMES.get(host, r"(?!)"), sentence))):
            continue
        out |= found
    return sorted(out)


# awards a new applicant can't apply for: renewals, invitations, former holders only (they stay in the catalog, flagged)
CLOSED_TO_NEW = re.compile(r"\b(renewals? only|for (current|previous|returning|former|existing) (recipients|scholars|scholarship holders|grantees|fellows) only|"
                           r"only (current|previous|returning|former|existing) (recipients|scholars|scholarship holders|grantees)|current recipients only|"
                           r"renewing recipients|by invitation only|invitation only|re-?invitation programme|for former (\w+ )?scholarship holders|"
                           r"ehemalige (stipendiat\w*|geförderte))\b", re.I)


def closed_to_new(r):
    """the words that say a new applicant can't apply, or None."""
    m = CLOSED_TO_NEW.search(" ".join(x for x in [r.get("name"), r.get("eligibility"), (r.get("description") or "")[:800]] if x))
    return m.group(0) if m else None


_NOT_ONE_AWARD = re.compile(r"^(browse|search|find|explore|view|see|list of|faqs?|frequently asked)\b|^all (scholarships|bursaries|awards|grants|opportunities)\b|"
                            r"\b(scholarships?|awards?|funding) (page|list|database|finder|search|search platform|search sites?)$|scholarship search\b|\.(org|com|net|edu)$|\b(platform|database|directory|search engine|search tool)s?$", re.I)


# ---------- the record ----------

CATEGORIES = {"scholarship", "grant", "bursary", "fellowship", "assistantship", "studentship", "tuition_discount", "fee_waiver", "deposit_waiver",
              "loan", "apprenticeship", "research_grant", "travel_grant", "prize", "sponsorship", "work_study", "other"}
LIST_FIELDS = ["host_countries", "programmes", "levels", "fields", "nationalities", "nationalities_excluded", "regions", "covers", "documents", "contact_emails"]
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
LEGACY_KIND = {"assistantship": "assistantship", "fee_waiver": "fee_waiver", "fellowship": "fellowship"}


def record(source, source_ref, **kw):
    """one funding record in the catalog's shape (supabase/migrations/0042), with defaults and derived fields."""
    r = {"source": source, "source_ref": str(source_ref)}
    r.update(kw)
    for f in LIST_FIELDS:
        r[f] = sorted({x for x in (r.get(f) or []) if x})
    r["name"] = clean(r.get("name"))
    r["category"] = r.get("category") or "scholarship"
    r["kind"] = LEGACY_KIND.get(r["category"]) or ("merit_scholarship" if r.get("provider_type") == "university" else "external")
    r.setdefault("deadlines", [])
    if not r.get("deadline") and r["deadlines"]:
        upcoming = sorted(d["date"] for d in r["deadlines"] if d.get("date") and d["date"] >= TODAY.isoformat())
        r["deadline"] = upcoming[0] if upcoming else max(d["date"] for d in r["deadlines"] if d.get("date"))
    r["status"] = r.get("status") or status_for(r.get("deadline"), r.get("rolling"), r.get("opens_on"))
    if r.get("amount_usd") is None:
        r["amount_usd"] = usd_per_year(r.get("amount_max") or r.get("amount_min"), r.get("currency"),
                                       r.get("amount_period") if r.get("amount_period") in PER_YEAR else "one_off")
    if r.get("intl_eligible") is None and r.get("domestic_only") is not None:
        r["intl_eligible"] = not r["domestic_only"]
    if r["category"] in ("tuition_discount", "fee_waiver") and r.get("amount_max") is None:  # "50% off tuition": the share, for matching
        m = re.search(r"\b(\d{1,3})\s?%", " ".join(x for x in [r.get("amount_note"), r.get("name")] if x))
        if m and 0 < int(m.group(1)) <= 100:
            r.setdefault("details", {})["percent_off"] = int(m.group(1))
    r["slug"] = f"{slugify(r['name'])}-{sha(source + ':' + r['source_ref'])[:6]}"
    r.setdefault("evidence", {})
    r.setdefault("details", {})
    shut = closed_to_new(r)
    if shut:
        r["details"] = {**r["details"], "closed_to_new_applicants": shut}
    r.setdefault("requirements", {})
    r["checked_at"] = r.get("checked_at") or NOW
    return r


def check(r, page_text=None):
    """the problems that keep a record out of the catalog (an empty list means it passes)."""
    bad = []
    if not r.get("name") or len(r["name"]) > 300:
        bad.append("name")
    elif _NOT_ONE_AWARD.search(r["name"].strip()):
        bad.append("not a single award (a listing or search page)")
    if r.get("category") not in CATEGORIES:
        bad.append("category")
    for f in ("url", "apply_url", "source_url"):
        if r.get(f) and not re.match(r"^https?://[^\s]+$", r[f]):
            bad.append(f)
    if not r.get("url"):
        bad.append("url missing")
    for d in [r.get("deadline"), r.get("opens_on")] + [x.get("date") for x in r.get("deadlines", [])]:
        if d and not ("2000-01-01" <= d <= f"{TODAY.year + 6}-12-31"):
            bad.append(f"date {d}")
    for f in ("amount_min", "amount_max"):
        v = r.get(f)
        if v is not None and not (0 < v < 10_000_000):
            bad.append(f)
    if r.get("currency") and r["currency"] not in FX:
        bad.append("currency")
    for e in r.get("contact_emails", []):
        if not EMAIL.fullmatch(e):
            bad.append(f"email {e}")
    if page_text:
        for field, quote in r.get("evidence", {}).items():
            if quote and not on_page(quote, page_text):
                bad.append(f"evidence {field}")
    return bad


# ---------- writing ----------

PART_SIZE = 20_000  # records per data file; bigger sources are split

def write(source, meta, records, rejected):
    """data/funding/<source>.jsonl.gz (sorted, reproducible) and the source's line in data/funding/sources.json."""
    os.makedirs(DATA, exist_ok=True)
    seen, out = set(), []
    for r in sorted(records, key=lambda x: x["source_ref"]):
        if r["source_ref"] in seen:
            continue
        seen.add(r["source_ref"])
        out.append(r)
    path = os.path.join(DATA, f"{source}.jsonl.gz")
    parts_dir = os.path.join(DATA, source)

    def gz_bytes(rows):
        buf = io.BytesIO()
        with gzip.GzipFile(fileobj=buf, mode="wb", mtime=0) as gz:
            for r in rows:
                gz.write((json.dumps(r, ensure_ascii=False, sort_keys=True) + "\n").encode())
        return buf.getvalue()

    def put(p, data):  # whole or not at all: another run may be reading it
        with open(p + ".tmp", "wb") as fh:
            fh.write(data)
        os.replace(p + ".tmp", p)

    digest = hashlib.sha256()
    if len(out) > PART_SIZE:  # a big source goes in parts (data/funding/<source>/part-0001.jsonl.gz ...): files git and GitHub handle well
        os.makedirs(parts_dir, exist_ok=True)
        names = []
        for i in range(0, len(out), PART_SIZE):
            name = f"part-{i // PART_SIZE + 1:04d}.jsonl.gz"
            data = gz_bytes(out[i:i + PART_SIZE])
            put(os.path.join(parts_dir, name), data)
            digest.update(data)
            names.append(name)
        for old in os.listdir(parts_dir):
            if old.startswith("part-") and old not in names:
                os.remove(os.path.join(parts_dir, old))
        if os.path.exists(path):
            os.remove(path)
    else:
        data = gz_bytes(out)
        put(path, data)
        digest.update(data)
        if os.path.isdir(parts_dir):
            for old in os.listdir(parts_dir):
                if old.startswith("part-"):
                    os.remove(os.path.join(parts_dir, old))
    man_path = os.path.join(DATA, "sources.json")
    by = {}
    for r in out:
        by[r["status"]] = by.get(r["status"], 0) + 1
    with open(os.path.join(DATA, ".sources.lock"), "w") as lk:  # collectors run side by side: one manifest update at a time
        fcntl.flock(lk, fcntl.LOCK_EX)
        man = json.load(open(man_path)) if os.path.exists(man_path) else {}
        cats = {}
        for r in out:
            cats[r.get("category") or "other"] = cats.get(r.get("category") or "other", 0) + 1
        man[source] = {**meta, "collected_at": NOW, "records": len(out), "rejected": len(rejected), "by_status": by,
                       "by_category": dict(sorted(cats.items(), key=lambda kv: -kv[1])),
                       "needs_review": sum(1 for r in out if r.get("review_state") == "needs_review"),
                       "intl_eligible": sum(1 for r in out if r.get("intl_eligible")), "sha256": digest.hexdigest(),
                       "parts": -(-len(out) // PART_SIZE) if len(out) > PART_SIZE else 1}
        tmp = man_path + ".tmp"
        json.dump(dict(sorted(man.items())), open(tmp, "w"), indent=1, ensure_ascii=False)
        os.replace(tmp, man_path)
    rj = os.path.join(DATA, "rejected", f"{source}.json")
    if rejected:
        os.makedirs(os.path.dirname(rj), exist_ok=True)
        json.dump(rejected[:500], open(rj, "w"), indent=1, ensure_ascii=False)
    elif os.path.exists(rj):
        os.remove(rj)  # nothing rejected this time: no stale list
    print(f"{source}: {len(out)} records, {len(rejected)} rejected -> {os.path.relpath(path, REPO)}")
    return out


def source_files(source):
    """a source's data files: the single file, or its parts in order."""
    path = os.path.join(DATA, f"{source}.jsonl.gz")
    parts_dir = os.path.join(DATA, source)
    parts = [os.path.join(parts_dir, n) for n in sorted(os.listdir(parts_dir)) if n.startswith("part-") and n.endswith(".jsonl.gz")] \
        if os.path.isdir(parts_dir) else []
    if parts and os.path.exists(path):  # both, while an older run still writes the single file: the newer wins
        return parts if min(os.path.getmtime(x) for x in parts) >= os.path.getmtime(path) else [path]
    return parts or [path]


def read(source):
    out = []
    for path in source_files(source):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            out.extend(json.loads(line) for line in f)
    return out


def sample(records, n, seed=7):
    rnd = random.Random(seed)
    return rnd.sample(records, min(n, len(records)))

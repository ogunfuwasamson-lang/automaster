"""The University of Twente's University Foundation awards and scholarships
(www.utwente.nl/en/universityfoundation/awards-and-scholarships/...): every page under that path in the site's sitemap.
An award has a page of its own (value, who it's for) and sub-pages for its criteria and registration, jury, board, history
and winners. The page of an award is read together with the criteria and sign-up pages it links to (same section of the
site, one level), and those pages are not records of their own; pages listing winners, recipients, juries, interviews and
biographies are rejected with that reason. Prizes and vouchers are kept when a student (or alumnus) can apply or be
nominated, and rejected when they are for staff, professionals or established entrepreneurs. PDFs are not read. robots.txt
has no rule for these pages and sets no crawl-delay.
Usage: python3 -I src_utwente.py [max_pages]
"""
import os
import re
import sys
from datetime import timedelta

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, TODAY, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, group_limit, intl_in, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, sections, without_thresholds, write)

SOURCE = "utwente"
BASE = "https://www.utwente.nl"
ROOT = f"{BASE}/en/universityfoundation/awards-and-scholarships/"
INSTITUTION = "University of Twente"
META = {"name": "The University of Twente's University Foundation awards and scholarships", "url": ROOT,
        "publisher": "Twente University Fund (Universiteitsfonds Twente)", "source_type": "university", "country": "NL",
        "terms": "robots.txt has no rule for these pages; every page under /en/universityfoundation/awards-and-scholarships/ in the sitemap"}
PAGE = re.compile(r"^" + re.escape(ROOT) + r"[^?#.]*$")
# the sub-pages of an award: criteria and sign-up, jury, board, background, winners (the slug's words, between hyphens)
SUB = re.compile(r"(?:^|-)(criteria|requirements?|procedure|apply|registration|board|jury|panel|who|winners?|winnaar|recipients?|recipient|list|"
                 r"interviews?|awarding|newsletter|previous)(?:-|$)")
SUB_WINNERS = re.compile(r"(?:^|-)(winners?|winnaar|recipients?|list|previous|interviews?)(?:-|$)")
SUB_RULES = re.compile(r"(?:^|-)(criteria|requirements?|procedure|apply|registration)(?:-|$)")
LINK_TEXT = re.compile(r"criteria|requirements|sign[- ]?up|application|registration|\bapply\b|procedure", re.I)
NOISE = re.compile(r"^(your donation counts.*|uw gift telt,?|elk jaar weer!?|donate here!?|doneer hier!?|register( now!?)?|send|"
                   r"do you have the|best idea\?|apply here!?)$", re.I)
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"
DATE = rf"(?:\d{{1,2}}(?:st|nd|rd|th)?\s+{MONTH},?\s+20\d\d|{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+20\d\d)"
DEADLINE = re.compile(rf"\b(?:deadline|closing date|closes?|apply by|(?:register|apply|sign up|submit\w*|nominat\w*)\s+(?:by|before|until)|"
                      rf"no later than|submitted up to|up to)\b[^.;]{{0,60}}?({DATE})", re.I)
NL_INTL = re.compile(r"\b(international (students?|applicants?|candidates?)|foreign students?|students? from countries|originate from|non-?EU)\b", re.I)
STAFF = re.compile(r"\b(assistant|associate) professors?\b|\bhealthcare professionals?\b|\bentrepreneurs?\b|\bearly[- ]career (academics|researchers)\b", re.I)
STUDENTS = re.compile(r"\b(students?|alumn(?:a|ae|i|us)|graduates?)\b", re.I)
FUNDING_WORDS = re.compile(r"[€]\s?\d|\d\s?euros?|\b(eligib\w*|criteria|apply|application|nominat\w*|candidates?)\b", re.I)


def lines_of(root):
    out = []
    for head, text in sections(root, levels=("h2", "h3", "h4")):
        out += [x for x in ([head] if head else []) + (text.split("\n") if text else []) if x and not NOISE.match(x.strip())]
    return out


def read(html):
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "svg"]):
        t.decompose()
    main = s.select_one("main.page-main") or s.body or s
    h1 = main.find("h1")
    name = clean(re.sub(r"\s+", " ", h1.get_text(" ", strip=True))) if h1 else None
    links = [(clean(a.get_text(" ", strip=True)) or "", a["href"]) for a in main.find_all("a", href=True)]
    return name, lines_of(main), links


def sub_links(url, links):
    """the criteria and sign-up pages an award page links to, in its own section of the site."""
    out = []
    for text, href in links:
        full = href if href.startswith("http") else (BASE + href if href.startswith("/") else None)
        if full and full.startswith(ROOT) and "." not in full[len(ROOT):] and LINK_TEXT.search(text) and full.rstrip("/") != url.rstrip("/") and full not in out:
            out.append(full)
    return out


def sentence_with(text, rx):
    for s in re.split(r"(?<=[.!?])(?<!\bDr\.)(?<!\bMr\.)(?<!\bMrs\.)(?<!\bMs\.)(?<!\bmax\.)(?<!\bca\.)(?<!\bir\.)\s+|\n+", text):
        if rx.search(s):
            return clean(s)
    return None


def convert(url, html, extra=()):
    """a record from an award's page and its criteria pages (extra: [(url, html)]), or None; the page text read is the second value."""
    name, lines, links = read(html)
    extra_lines, apply_url = [], None
    for u, h in extra:
        _, ls, lk = read(h)
        extra_lines += ls
        apply_url = apply_url or next((href for _, href in lk if "/universityfoundation/forms/" in href), None)
    apply_url = apply_url or next((href for _, href in links if "/universityfoundation/forms/" in href), None)
    page_text = "\n".join(lines + extra_lines)
    if not name:
        return None, page_text
    if name == name.lower():
        name = name.title()
    body = [x for x in lines if x.strip().lower() != name.lower()]
    text = "\n".join(body + extra_lines)
    lead = " ".join(body[:2])
    if not FUNDING_WORDS.search(text):
        return None, page_text  # a biography or a bare list of links: nothing to apply for
    if STAFF.search(lead + " " + " ".join(extra_lines[:6])) and not STUDENTS.search(lead):
        return {"reject": "not for students (a prize or voucher for staff, professionals or entrepreneurs)"}, page_text
    # only lines that say euros: "250 - 500 words" in a motivation letter is not an amount
    money_text = "\n".join(x for x in without_thresholds(text).split("\n") if re.search(r"€\s?\d|\d\s?euros?", x, re.I))
    line, lo, hi, cur = money_line(money_text, "EUR") if money_text else (None, None, None, None)
    m = DEADLINE.search(text)
    closes = parse_date(m.group(1)) if m else None
    dom, intl = None, None
    said, shut = intl_in(text, NL_INTL)
    if said and not shut:
        dom, intl = False, True
    elif shut and not said:
        dom, intl = True, False
    first = body[0] if body else ""
    amount_sentence = sentence_with(line or "", re.compile(r"[€]\s?\d|\d\s?euros?", re.I)) if line else None
    category = "prize" if re.search(r"\b(voucher|prize|award)\b", name, re.I) else (category_of(name, default="") or category_of(amount_sentence or first))
    nomination = bool(re.search(r"no open application|selection only|can only be nominated|nominated by|registration .{0,20}not possible", text, re.I))
    covers = ["tuition"] if re.search(r"covers? the full tuition", text, re.I) else []
    emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
    evidence = {k: v for k, v in {"name": name, "amount": amount_sentence if (lo or hi) else None,
                                  "deadline": (sentence_with(text, re.compile(re.escape(m.group(1)))) if closes else None)}.items() if v}
    levels = sorted(set(levels_in(f"{name} {text}")) - {"language", "vocational", "school"})
    return record(
        SOURCE, url[len(ROOT):].rstrip("/"), name=name, url=url, apply_url=apply_url or url, source_url=url, sponsor="Twente University Fund",
        provider_type="university", provider_country="NL", institution=INSTITUTION, host_countries=["NL"], levels=levels,
        fields=sorted(set(fields_in(re.sub(r"(?i)\b(ic|circuit) design\b", "circuit engineering", f"{name} {lead}")))) or ["any"], domestic_only=dom, intl_eligible=intl,
        nationalities=nationalities_in(f"{name}. {text}", "NL"), category=category, covers=covers,
        amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(amount_sentence) if (lo or hi) else None,
        amount_note=(clean(line) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
        application_mode="nomination" if nomination else "direct", requirements=requirements_in(text), description=clean(" ".join(body[:2]))[:700] or None,
        eligibility=None, contact_emails=emails, language="en",
        details={k: v for k, v in {"restricted_to": group_limit(name, re.sub(r"\b(Ms|Mr|Mrs|Dr)\.\s", r"\1 ", " ".join(x if re.search(r"[.;:!?]$", x) else x + "." for x in (extra_lines or body)))),
                                   "criteria_pages": [u for u, _ in extra] or None}.items() if v},
        evidence=evidence, review_state="auto_verified",
    ), page_text


def reason_for(slug):
    if SUB_WINNERS.search(slug):
        return "lists past winners or recipients (or interviews with them)"
    if SUB_RULES.search(slug):
        return "criteria or sign-up sub-page of an award (not linked from an award page; read with its award when linked)"
    return "a sub-page of an award (jury, board, background), not an award"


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
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected, names = [], [], set()
    old = (TODAY - timedelta(days=365)).isoformat()
    for url in urls[:limit] if limit else urls:
        slug = url[len(ROOT):].rstrip("/")
        ref = slug or "index"
        last = slug.rsplit("/", 1)[-1]
        if not slug:
            rejected.append({"source_ref": ref, "name": None, "problems": ["index page (the list of awards)"]})
            continue
        if SUB.search(last):
            rejected.append({"source_ref": ref, "name": None, "problems": [reason_for(last)]})
            continue
        try:
            html = f.get(url, redirects=False)
            extra = []
            for link in sub_links(url, read(html)[2]):
                try:
                    extra.append((link, f.get(link, redirects=False)))
                except (HTTPError, Blocked):
                    pass
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            r, page_text = convert(url, html, extra)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not r:
            rejected.append({"source_ref": ref, "name": None, "problems": ["not an award page (no award details: a biography or a list of links)"]})
            continue
        if "reject" in r:
            rejected.append({"source_ref": ref, "name": None, "problems": [r["reject"]]})
            continue
        if r.get("deadline") and r["deadline"] < old:
            rejected.append({"source_ref": ref, "name": r["name"], "problems": ["an old call"]})
            continue
        bad = check(r, page_text)
        if not bad and norm_for_match(r["name"]) in names:
            continue  # the same award on two pages
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
        if not bad:
            names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)}, rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

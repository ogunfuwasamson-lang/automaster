"""Thompson Rivers University's (Kamloops, BC) scholarships, awards, bursaries and funding programmes: the award pages in the site's
sitemap under www.tru.ca/awards/ (Student Awards & Financial Aid), /truworld/future-students/scholarships/ (international students),
/studyabroad/resources/awards/ and /law/students/awards/. Most pages list many awards, each under its own heading (an h2-h6 or an
accordion title) with its value, eligibility and deadline under it, so a record is one heading that names an award and has details
under it; a heading that only groups awards (it has award headings under it) is a record only if it states an amount of its own, and
the eligibility lines of the group (for example "be a Canadian citizen or permanent resident" under "Undergraduate Entrance Scholarships")
count for the awards in it. A page that is itself one award (h1) is one record. Guides, loan and student-aid pages, FAQs, policies,
senate committee pages, key dates and past-recipient pages are left out with a reason. The sitemap lists each page twice (http and
https); the https one is read. robots.txt has no rule for these pages (the 2-second pause between requests is kept).
Usage: python3 -I src_tru.py [max_pages]
"""
import os
import re
import sys
import urllib.parse

from bs4 import BeautifulSoup, Comment, NavigableString

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (EMAIL, Blocked, Fetcher, HTTPError, audience, category_of, check, clean, fields_in, group_limit, levels_in, money_line,
                    nationalities_in, norm_for_match, parse_date, period_in, record, requirements_in, slugify, without_thresholds, write)

SOURCE = "tru"
BASE = "https://www.tru.ca"
INSTITUTION = "Thompson Rivers University"
META = {"name": "Thompson Rivers University's scholarships, awards and bursaries", "url": f"{BASE}/awards/", "publisher": INSTITUTION,
        "source_type": "university", "country": "CA",
        "terms": "robots.txt has no rule for these pages; the award pages of the student awards, TRU World scholarships, study abroad and law sections in the sitemap"}
PAGE = re.compile(r"^https?://www\.tru\.ca/(?:(?:[^?#]*/)?awards/|truworld/future-students/scholarships/)[^?#]*$")
# pages that are not an award, by what they are (the reason is kept in the rejected list)
SKIP = [(r"/senate/committees/", "senate committee page (not an award)"),
        (r"/(award-policies|awards-definitions|faq|thank-your-donor|samples|contact|status|paymentrequests)\b", "policy, FAQ or contact page (not an award)"),
        (r"/financial-advising", "budgeting and money-management guide (not an award)"),
        (r"/government-programs/(student-aid|student-loan|part-time|outside-bc|us-student-aid|faq)\b|/government-programs\.html", "student loan and student-aid guide (not an award)"),
        (r"/strongerbc-future-skills-grant-form", "application form (not an award)"),
        (r"/(open-learning|student-awards-key-dates)", "information page (not an award)"),
        (r"/(external-funding)\b|/awards/awards\.html|/awards/$", "index of awards or award-search sites (not one award)"),
        (r"/in-course-awards", "table of application windows for in-course awards (awards are named in the Awards Guide, not here)"),
        (r"/workstudy-job-roster", "job roster (not an award)"),
        (r"/faculty-of-law-valedictorians", "past recipients (not an award)"),
        (r"/law/students/awards/application-form", "application form (not an award)")]
GROUP_CA = re.compile(r"\b(indigenous|first nations|métis|metis|inuit|aboriginal|women(?!['’]s)|female|black|refugees?|"
                      r"disabilit\w*|disabled|(?:son|daughter|child|children|dependant|dependent)s? of)\b", re.I)
AWARD_WORD = re.compile(r"\b(scholarships?|bursar(?:y|ies)|awards?|grants?|fellowships?|prizes?|medals?|waivers?|loans?|funds?|funding|incentive|work\s?study)\b", re.I)
NOT_NAME = re.compile(r"^(how|what|who|when|where|why|about|sample|apply|application|eligib|general|contact|more|see|view|new for|do |can |is |are )|"
                      r"\b(faqs?|criteria|guide|definitions?|polic(y|ies)|recipients?|forms?|instructions|requirements|adjudication|key dates|deadlines?|budget)\b|\?$", re.I)
CUE = re.compile(r"eligib|deadline|\bapply\b|applications?\b|nominat|automatic|available (?:to|for)|open to|awarded to|granted to|given to|must be|students who|recipients?\b", re.I)
SUB_OK = re.compile(r"eligib|apply|application|deadline|about|details|how|criteria|amount|value|who |requirement|funding|when|general|cost|terms|conditions|new for|award|bursar|scholarship|dates|selection|benefit|duties|qualif|overview", re.I)
SUB_NO = re.compile(r"programs?\b|courses?\b|faq|stories|related|news|links|search", re.I)
DATE = r"(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\.? \d{1,2}(?:st|nd|rd|th)?,? 20\d\d|" \
       r"\d{1,2}(?:st|nd|rd|th)? (?:January|February|March|April|May|June|July|August|September|October|November|December),? 20\d\d)"
DEADLINE_CUE = re.compile(r"deadline|apply by|applications? (?:close|due)|closing date|must be received|submitted by", re.I)
PREFER = re.compile(r"\bprefer\w*|\bpriority\b|encourag\w*|\bif you (?:identify|are|believe)|equity[- ]deserving", re.I)
BLOCKS = {"p", "li", "div", "dd", "dt", "td", "th", "tr", "br", "ul", "ol", "dl", "table", "section", "article", "blockquote", "header", "footer",
          "aside", "main", "form", "fieldset", "figure", "figcaption", "pre", "hr"}


def events(root):
    """the text of a page in order: ("h", level, heading) and ("l", one line of text). An h1-h6 and an accordion title are headings."""
    line = []
    out = []

    def flush():
        t = clean("".join(line))
        if t:
            out.append(("l", t))
        line.clear()

    def walk(el):
        for c in el.children:
            if isinstance(c, Comment):
                continue
            if isinstance(c, NavigableString):
                line.append(str(c))
            elif c.name in ("script", "style", "noscript", "template", "svg"):
                continue
            elif re.fullmatch(r"h[1-6]", c.name or "") or "accordion-toggle" in (c.get("class") or []):
                flush()
                t = clean(c.get_text(" ", strip=True))
                if t:
                    out.append(("h", int(c.name[1]) if re.fullmatch(r"h[1-6]", c.name) else 6, re.sub(r"\s+", " ", t)))
            else:
                block = c.name in BLOCKS
                if block:
                    flush()
                walk(c)
                if block:
                    flush()

    walk(root)
    flush()
    return out


def is_award(name, parent_name=None):
    name = re.sub(r"\s*\([^)]*\)\s*$", "", name) if name and len(name) > 120 else name  # a long list of chapters in brackets after the name
    if not name or len(name) > 120 or NOT_NAME.search(name) or not AWARD_WORD.search(name):
        return False
    if parent_name and norm_for_match(parent_name) in norm_for_match(name):  # "<award> for 2026 - 2027" continues the award above it
        return False
    return True


def blocks(evs):
    """[(level, name, own lines, ancestors' own lines, has_award_children, own lines + lines of the sub-headings that are not awards)]"""
    items = []  # [level, heading, lines]
    for e in evs:
        if e[0] == "h":
            items.append([e[1], e[2], []])
        elif items:
            items[-1][2].append(e[1])
    out = []
    n = len(items)
    for i, (lvl, name, lines) in enumerate(items):
        # the nearest heading above that is above this one in level
        anc = []
        want = lvl
        for j in range(i - 1, -1, -1):
            if items[j][0] < want:
                anc.append(items[j])
                want = items[j][0]
        parent = anc[0][1] if anc else None
        if not is_award(name, parent):
            continue
        end = next((j for j in range(i + 1, n) if items[j][0] <= lvl), n)
        full, kids, j = list(lines), False, i + 1
        while j < end:
            if is_award(items[j][1], name):
                kids = True
                k = next((m for m in range(j + 1, end) if items[m][0] <= items[j][0]), end)
                j = k
                continue
            if not kids and SUB_OK.search(items[j][1]) and not SUB_NO.search(items[j][1]):
                full += [items[j][1]] + items[j][2]
            j += 1
        out.append({"level": lvl, "name": name, "lines": lines, "text_lines": full, "kids": kids,
                    "context": [l for a in reversed(anc) if a[0] > 1 for l in a[2]], "parent": parent})
    return out


def sentences(lines):
    return [s for l in lines for s in re.split(r"(?<=[.;!?])\s+", l) if s]


def without_preferences(lines):
    """the lines minus preference sentences and the list a preference sentence introduces ("Preference will be given to:" and its items)."""
    out, skip = [], 0
    for l in lines:
        if skip:
            skip -= 1
            if len(l) < 70 and not l.endswith("."):
                continue
            skip = 0
        if PREFER.search(l):
            if l.rstrip().endswith(":"):
                skip = 6
            l = " ".join(x for x in re.split(r"(?<=[.;!?])\s+", l) if not PREFER.search(x))  # keep the other sentences of the line
            if not l:
                continue
        out.append(l)
    return out


def convert(url, html):
    """the awards on one page: ([records], page_text), or (None, page_text) with the page's reason in the caller."""
    s = BeautifulSoup(html, "lxml")
    for t in s(["script", "style", "noscript", "nav", "footer", "aside", "svg", "subtitle"]):  # (the h1 sits in a header inside <main>)
        t.decompose()
    for t in s.select(".sidebar-left, .sectionNav, .side-nav-mobile"):
        t.decompose()
    body = s.select_one("main") or s.body or s
    page_text = clean(body.get_text(" ", strip=True)) or ""
    path = urllib.parse.urlsplit(url).path
    ref_path = re.sub(r"\.html$", "", path.strip("/"))
    h1 = body.find("h1")
    page_title = clean(h1.get_text(" ", strip=True)) if h1 else None
    out = []
    for b in blocks(events(body)):
        name = re.sub(r"\s*[:\-–]\s*$", "", b["name"]).strip()
        if len(name) > 120:
            name = re.sub(r"\s*\([^)]*\)\s*$", "", name)
        own = [l for l in b["lines"]]
        text_lines = own if b["kids"] else b["text_lines"]
        if b["kids"] and b["level"] <= 1:
            continue  # a page title that groups awards
        text = "\n".join(text_lines)
        if not text:
            continue
        money_text = next((x for l in text_lines for x in re.split(r"(?<=[.;])\s+", l) if re.search(r"\$\s?\d", x)), "")
        line, lo, hi, cur = (None,) * 4
        if money_text:  # the amount outside brackets first ("$3,000 each ($1,000 in year one and $2,000 in year two)")
            for t in (re.sub(r"\([^)]*\)", " ", money_text), money_text):
                line, lo, hi, cur = money_line(without_thresholds(t), None, dollar="CAD")
                if lo or hi:
                    break
        if b["kids"] and not (lo or hi):
            continue  # a group of awards, not an award itself
        if not (lo or hi or CUE.search(text)):
            continue  # a heading with nothing about an award under it
        context = [l for l in b["context"]]
        kept = without_preferences(text_lines)
        who = "\n".join(kept + without_preferences(context))
        dom, intl = audience(who, "CA")
        if dom is None and intl is None and re.search(r"\bdomestic (students?|applicants?)\b(?! and)", who, re.I) and not re.search(r"international", who, re.I):
            dom, intl = True, False
        truworld = "/truworld/" in path
        if dom is None and intl is None and truworld:  # TRU World's pages are for international students
            dom, intl = False, True
        closes = closes_words = None
        for i, l in enumerate(text_lines):
            if DEADLINE_CUE.search(l):
                for sent in re.split(r"(?<=[.;!?])\s+", " ".join(text_lines[i:i + 2])):
                    m = re.search(DATE, sent)
                    if m and parse_date(m.group(0)):
                        closes, closes_words = parse_date(m.group(0)), m.group(0)
                        break
            if closes:
                break
        deadline_text = next((l for l in text_lines if re.match(r"(application )?deadline\b", l, re.I)), None)
        automatic = bool(re.search(r"automatically (be )?considered|no application is (required|needed)|do not require a separate application|"
                                   r"automatic scholarship|automatically be considered|administered automatically|no need to apply", text, re.I))
        rolling = bool(re.search(r"\b(ongoing|year[- ]round|rolling)\b", text, re.I))
        category = "work_study" if re.search(r"work\s?study", name, re.I) else (category_of(name, default="") or category_of(f"{name} {text_lines[0] if text_lines else ''}"))
        levels = sorted(set(levels_in(f"{name} {b['parent'] or ''} {' '.join(text_lines[:4])}")) - {"language", "school", "vocational"})
        external = "/law/students/awards/external-awards" in path
        government = "/government-programs/" in path
        emails = sorted({e.rstrip(".") for e in EMAIL.findall(text) if EMAIL.fullmatch(e.rstrip("."))})[:3]
        names_text = re.sub(r"\bU\.?S\.? citizens", "American citizens", "\n".join(kept))
        evidence = {k: v for k, v in {"name": b["name"], "amount": money_text if (lo or hi) else None, "deadline": closes_words}.items() if v}
        out.append(record(
            SOURCE, f"{ref_path}#{slugify(name, 60)}", name=name, url=url, apply_url=url, source_url=url,
            sponsor=None if external else ("Government of British Columbia" if government else INSTITUTION),
            provider_type="university", provider_country="CA", institution=INSTITUTION, host_countries=["CA"], levels=levels,
            fields=sorted(set(fields_in(f"{name} {' '.join(text_lines[:3])}"))) or ["any"], domestic_only=dom, intl_eligible=intl,
            nationalities=nationalities_in(names_text, "CA"), category=category,
            amount_min=lo, amount_max=hi, currency=cur if (lo or hi) else None, amount_period=period_in(money_text) if (lo or hi) else None,
            amount_note=(clean(money_text) or "")[:300] or None, deadline=closes, deadlines=[{"date": closes, "label": "Deadline"}] if closes else [],
            rolling=rolling or None, application_mode="automatic" if automatic else "direct", requirements=requirements_in(text),
            description=" ".join(text_lines[:3])[:800] or None, eligibility="\n".join(text_lines)[:1500], contact_emails=emails, language="en",
            details={k: v for k, v in {"list": page_title, "section": b["parent"], "deadline_text": deadline_text,
                                       "need_based": bool(re.search(r"financial need|bursar", text + name, re.I)) or None,
                                       "external": True if external else None, "administered_by_tru": True if (external or government) else None,
                                       "restricted_to": group_limit(name, "\n".join(kept), words=GROUP_CA)}.items() if v},
            evidence=evidence, review_state="auto_verified",
        ))
    return out or None, page_text


def get_page(f, url):
    """the page, following one redirect that stays on the same site; never another site."""
    try:
        return f.get(url, redirects=False), url
    except HTTPError as e:
        if 300 <= e.status < 400 and e.location and urllib.parse.urlsplit(e.location).netloc == urllib.parse.urlsplit(url).netloc:
            return f.get(e.location, redirects=False), e.location
        raise


def skip_reason(url):
    for rx, why in SKIP:
        if re.search(rx, url):
            return why
    return None


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    f = Fetcher(delay=2)
    robots = f.get(f"{BASE}/robots.txt", cache=False)
    queue = re.findall(r"(?im)^sitemap:\s*(\S+)", robots) or [f"{BASE}/sitemap.xml"]
    seen, found = set(), set()
    while queue:
        sm = queue.pop(0).replace("&amp;", "&")
        if sm in seen:
            continue
        seen.add(sm)
        try:
            body = f.get(sm)
        except (HTTPError, Blocked):
            continue
        locs = [u.strip() for u in re.findall(r"<loc>\s*([^<]+?)\s*</loc>", body)]
        if "<sitemapindex" in body:
            queue.extend(locs)
        else:
            found |= {u for u in locs if PAGE.match(u)}
    by_path = {}
    for u in sorted(found):  # each page is listed as http and https: the https one is read
        key = urllib.parse.urlsplit(u).path
        if key not in by_path or u.startswith("https"):
            by_path[key] = u
    urls = sorted(by_path.values())
    print(f"sitemap: {len(urls)} pages", flush=True)
    records, rejected, names, folded = [], [], set(), 0
    for url in urls[:limit] if limit else urls:
        ref = re.sub(r"\.html$", "", urllib.parse.urlsplit(url).path.strip("/")) or "index"
        why = skip_reason(url)
        if why:
            rejected.append({"source_ref": ref, "name": None, "problems": [why]})
            continue
        try:
            html, final = get_page(f, url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": ref, "name": None, "problems": [str(e)]})
            continue
        try:
            found_here, page_text = convert(final, html)
        except Exception as e:  # one page that can't be read is left out, not the end of the run
            rejected.append({"source_ref": ref, "name": None, "problems": [f"unreadable: {type(e).__name__}: {e}"[:200]]})
            continue
        if not found_here:
            rejected.append({"source_ref": ref, "name": None, "problems": ["no award found on the page (a guide, an index or general information)"]})
            continue
        for r in found_here:
            bad = check(r, page_text)
            if not bad and norm_for_match(r["name"]) in names:  # an award listed twice is kept once
                folded += 1
                continue
            (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
            if not bad:
                names.add(norm_for_match(r["name"]))
    write(SOURCE, META, records, rejected)
    print(f"kept {len(records)} ({folded} listed twice, folded in), rejected {len(rejected)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

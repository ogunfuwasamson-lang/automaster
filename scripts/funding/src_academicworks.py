"""Universities' own scholarship portals on AcademicWorks (Blackbaud): every award each university lists publicly, US
(.academicworks.com) and Canada (.academicworks.ca). The portals come from academicworks_find.py (which asks each
registered institution's likely address once); each portal's listing gives every award's name, amount, deadline and
the start of its description, and each award's own page the full description, requirements and the questions the
application asks. Every quoted fact is checked against the page it came from. robots.txt on the portals disallows
nothing for general crawlers.

Awards for a university's own students are labelled as such: domestic-only when the page asks for citizenship,
permanent residence, state residency or a US federal aid form (FAFSA), or says international students can't apply; open
to international students when it says so ("Citizenship: Any" counts; "open to all students", meaning every student of
that university, doesn't); unknown otherwise, or when the page says both.

Incremental: an award already read in full (data/funding/academicworks.jsonl.gz, committed) is reused while its listing
line is unchanged, so later sessions read only what's new or changed. Each portal read is saved on its own (in the
cache folder), so two runs can share out the portals; the data file is rebuilt from them. Usage:
  python3 -I src_academicworks.py [--budget N] [--skip hosts.json | --only hosts.json] [--combine]
"""
import argparse
import concurrent.futures as cf
import gzip
import json
import os
import re
import sys
import threading
import time
import zlib

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (CACHE, DATA, NOW, TODAY, closed_to_new, norm_for_match, read, sha, source_files, Blocked, Fetcher, HTTPError, category_of, check, clean, fields_in, intl_in, levels_in,
                    parse_date, parse_money, period_in, record, requirements_in, write)

SOURCE = "academicworks"
HERE = os.path.dirname(os.path.abspath(__file__))
PORTALS = os.path.join(HERE, "academicworks_portals.json")
META = {"name": "University scholarship portals on AcademicWorks", "url": "https://www.blackbaud.com/products/blackbaud-awards-management",
        "publisher": "each university (hosted by Blackbaud AcademicWorks)", "source_type": "university",
        "terms": "robots.txt on each portal: User-agent * Disallow (nothing); public award listings"}
WORKERS = 3          # portals read at once (each its own host, one request at a time)
DELAY = 1.2          # seconds between requests to one portal

DOMESTIC = re.compile(r"\b(u\.?s\.? citizens?(hip)?|united states citizens?(hip)?|citizens? of the united states|permanent residents?|green card|"
                      r"daca|fafsa|eligible non-?citizens?|resident of (the state of )?[A-Z][a-z]+|[A-Z][a-z]+ residents? (only|required)|in-state|"
                      r"canadian citizens?|citizens? of canada|landed immigrants?|protected persons?|osap|student aid (bc|alberta|saskatchewan|manitoba)|"
                      r"indigenous (students|applicants)|first nations|métis|metis|inuit)\b", re.I)
# "open to all students" isn't on this list: on a university's portal it means every student of that university (any major)
INTERNATIONAL = re.compile(r"\b(international (students?|applicants?|undergraduates?|graduate students?)|international ?(/|and|or) ?[\w-]+ students?|"
                           r"study permit|f-?1 (visa|status|students?)|j-?1 (visa|status|students?)|non-?resident aliens?|students? on (a )?(student )?visas?|"
                           r"open to all nationalities|regardless of (citizenship|nationality)|citizenship( status| requirements?)?\s*:\s*(any|not a requirement|none))\b", re.I)


def who_may_apply(words):
    """(domestic_only, intl_eligible) from an award's words: None where they don't say, or say both."""
    said, shut = intl_in(words, INTERNATIONAL)
    if said and shut:
        return None, None
    if said:
        return False, True
    if shut or DOMESTIC.search(words):
        return True, False
    return None, None


class Inactive(Exception):
    """a demonstration or retired portal: its listings aren't real awards."""


def portal_rows(f, host):
    """every award the portal lists: (id, name, award text, teaser, deadline text, ended), and the listing page texts."""
    base = f"https://{host}"
    first = f.get(f"{base}/opportunities")
    soup = BeautifulSoup(first, "lxml")
    if re.search(r"demonstration purposes only|not active\. please do not apply|this site is no longer (active|in use)|test site", soup.get_text(" "), re.I):
        raise Inactive(host)
    pages = [int(o["value"]) for o in soup.select("select.js-page-select option[value]") if o["value"].isdigit()]
    out, texts = [], {}
    for n in range(1, (max(pages) if pages else 1) + 1):
        url = f"{base}/opportunities" if n == 1 else f"{base}/opportunities?page={n}"
        html = first if n == 1 else f.get(url)
        s = soup if n == 1 else BeautifulSoup(html, "lxml")
        texts[url] = clean(s.get_text(" ", strip=True)) or ""
        for tr in s.select("table tbody tr"):
            a = tr.select_one('a[href^="/opportunities/"]')
            if not a:
                continue
            m = re.match(r"^/opportunities/(\d+)", a["href"])
            if not m:
                continue
            tds = tr.find_all("td")
            award = clean(tds[0].get_text(" ", strip=True)) if tds else None
            teaser = tr.select_one("th div")
            last = clean(tds[-1].get_text(" ", strip=True)) if len(tds) > 1 else ""
            out.append({"id": m.group(1), "name": clean(a.get_text(" ", strip=True)), "award": award,
                        "teaser": clean(teaser.get_text(" ", strip=True)) if teaser else None,
                        "deadline_text": clean(re.sub(r"^deadline\s*", "", last or "", flags=re.I)) or None,
                        "ended": bool(re.search(r"\bended\b", last or "", re.I)), "listing": url})
    return out, texts


def external_rows(f, host):
    """the outside scholarships a portal lists for its students (/opportunities/external): name, amount, deadline, the
    sponsor's own link, and the listing page they were read from."""
    base = f"https://{host}/opportunities/external"
    first = f.get(base)
    soup = BeautifulSoup(first, "lxml")
    pages = [int(o["value"]) for o in soup.select("select.js-page-select option[value]") if o["value"].isdigit()]
    out, texts = [], {}
    for n in range(1, (max(pages) if pages else 1) + 1):
        url = base if n == 1 else f"{base}?page={n}"
        s = soup if n == 1 else BeautifulSoup(f.get(url), "lxml")
        texts[url] = clean(s.get_text(" ", strip=True)) or ""
        for tr in s.select("table tbody tr"):
            a = tr.select_one('a[href^="/opportunities/"]')
            m = re.match(r"^/opportunities/(\d+)", a["href"]) if a else None
            if not m:
                continue
            tds = tr.find_all("td")
            teaser = tr.select_one("th div")
            last = clean(tds[-1].get_text(" ", strip=True)) if len(tds) > 1 else ""
            visit = next((x["href"] for x in tr.select("a[href]") if x["href"].startswith("http")), None)
            out.append({"id": m.group(1), "name": clean(a.get_text(" ", strip=True)), "award": clean(tds[0].get_text(" ", strip=True)) if tds else None,
                        "teaser": clean(teaser.get_text(" ", strip=True)) if teaser else None,
                        "deadline_text": clean(re.sub(r"^(visit\s*)?(deadline\s*)?", "", last or "", flags=re.I)) or None,
                        "ended": bool(re.search(r"\bended\b", last or "", re.I)), "listing": url, "visit": visit})
    return out, texts


def detail(f, host, oid):
    html = f.get(f"https://{host}/opportunities/{oid}")
    s = BeautifulSoup(html, "lxml")
    sec = s.select_one("section.js-opportunity") or s.select_one("#main") or s
    for t in sec(["script", "style", "noscript"]):
        t.decompose()
    head = sec.select_one("header")
    name = clean(head.select_one("h1,h2,h3").get_text(" ", strip=True)) if head and head.select_one("h1,h2,h3") else None
    desc = clean("\n".join(p.get_text(" ", strip=True) for p in head.select("p"))) if head else None
    pairs = {}
    for dl in sec.select("dl"):
        dt, dd = dl.find("dt"), dl.find("dd")
        if dt and dd:
            items = [clean(li.get_text(" ", strip=True)) for li in dd.select("li.js-question")] or [clean(li.get_text(" ", strip=True)) for li in dd.select("li")]
            pairs[clean(dt.get_text(" ", strip=True)).lower()] = {"text": clean(dd.get_text(" ", strip=True)), "items": [x for x in items if x]}
    return {"name": name, "description": desc, "pairs": pairs, "page_text": clean(sec.get_text(" ", strip=True)) or ""}


def convert(portal, row, d):
    host, oid = portal["host"], row["id"]
    us = portal["country"] == "US"
    cur = "USD" if us else "CAD"
    pairs = (d or {}).get("pairs", {})
    award = (pairs.get("award") or {}).get("text") or row["award"]
    deadline_text = (pairs.get("deadline") or {}).get("text") or row["deadline_text"]
    desc = (d or {}).get("description") or row["teaser"]
    name = (d or {}).get("name") or row["name"]
    lo, hi, c = parse_money(award, cur, dollar=cur) if award else (None, None, None)
    deadline = parse_date(deadline_text or "", month_first=True)
    reqs_text = " ".join(x for x in [desc] + [(v or {}).get("text") or "" for k, v in pairs.items() if k not in ("award", "deadline")] if x)
    questions = (pairs.get("supplemental questions") or {}).get("items") or []
    conditions = [v["text"] for k, v in pairs.items() if k not in ("award", "deadline", "supplemental questions") and v.get("text")]
    blob = " ".join(x for x in [name, desc, reqs_text] if x)
    domestic_only, intl = who_may_apply(blob)
    req = requirements_in(reqs_text)
    if re.search(r"\bfinancial need\b|\bneed[- ]based\b|\bdemonstrated? need\b", blob, re.I):
        req["need_based"] = True
    status = "closed" if (row["ended"] and not (deadline and deadline >= TODAY.isoformat())) else None
    evidence = {k: v for k, v in {"name": name, "amount": award, "deadline": deadline_text if deadline else None,
                                  "eligibility": (desc or "")[:300] or None}.items() if v}
    url = f"https://{host}/opportunities/{oid}"
    return record(
        SOURCE, f"{host}:{oid}",
        name=name,
        url=url,
        source_url=url,
        sponsor=portal.get("name"),
        provider_type="university",
        provider_country=portal["country"],
        institution=portal.get("name"),
        host_countries=[portal["country"]],
        levels=levels_in(blob),
        fields=fields_in(f"{name} {desc or ''}"),
        domestic_only=domestic_only,  # unknown stays unknown
        intl_eligible=intl,
        category=category_of(name),
        amount_min=lo,
        amount_max=hi,
        currency=c,
        amount_period=period_in(award) if award else None,
        amount_note=award,
        deadline=deadline,
        deadlines=[{"date": deadline, "label": deadline_text}] if deadline else [],
        status=status,
        application_mode="via_university",
        requirements=req,
        documents=[q for q in questions if re.search(r"\b(upload|attach|submit|provide|letter|essay|statement|transcript|resume|cv|reference)\b", q, re.I)][:15],
        description=desc,
        eligibility=clean("\n".join([desc or ""] + conditions)) or None,
        language="en" if us or not re.search(r"\b(les|des|est|pour|une)\b", blob) else "fr",
        details={"portal": host, "questions": questions[:20], "conditions": conditions[:20], "detail_read": d is not None, "ended": row["ended"],
                 "institution_ref": {"registry": portal["registry"], "id": portal["registry_id"]} if portal.get("registry") and portal.get("registry_id") else None,
                 "audience": "students of this university (most awards need admission or enrolment first)"},
        evidence=evidence,
        review_state="auto_verified",
    ), (d or {}).get("page_text")


SHARDS = os.path.join(CACHE, "academicworks_shards")  # one file per portal while runs go on; combined into the data file


RENEWAL = re.compile(r"\b(renewal only|renewals only|for (current|previous|returning) (recipients|scholars) only|only (current|previous|returning) recipients|"
                     r"current recipients only|renewing recipients|by invitation only|invitation only|nominat(ed|ion) only)\b", re.I)


def rederive(r):
    """the labels worked out from a record's words, recomputed with today's rules (older runs used older ones)."""
    words = " ".join(x for x in [r.get("name"), r.get("description"), r.get("eligibility")] if x)
    r["fields"] = sorted(set(fields_in(f"{r.get('name') or ''} {r.get('description') or ''}")))
    r["levels"] = sorted(set(levels_in(words)))
    d = dict(r.get("details") or {})
    r["domestic_only"], r["intl_eligible"] = who_may_apply(" ".join(x for x in [words, " ".join(d.get("questions") or [])] if x))
    shut = closed_to_new(r) or (RENEWAL.search(words).group(0) if RENEWAL.search(words) else None)
    if shut:
        d["closed_to_new_applicants"] = shut  # a real award, but not one a new student can apply for
    else:
        d.pop("closed_to_new_applicants", None)
    r["details"] = d
    return r


def existing():
    """the committed data file's records (another run may be rewriting it: read again on a torn read)."""
    for attempt in range(5):
        if not any(os.path.exists(p) for p in source_files(SOURCE)):
            return {}
        try:
            return {r["source_ref"]: r for r in read(SOURCE)}  # the single file or its parts
        except (OSError, EOFError, ValueError, zlib.error):
            time.sleep(3)
    raise RuntimeError(f"couldn't read {SOURCE}'s data")


def save_shard(host, records, rejected, inactive=False):
    os.makedirs(SHARDS, exist_ok=True)
    path = os.path.join(SHARDS, f"{host}.json")
    with open(path + ".tmp", "w", encoding="utf-8") as fh:
        json.dump({"host": host, "records": records, "rejected": rejected, "inactive": inactive, "at": NOW}, fh, ensure_ascii=False)
    os.replace(path + ".tmp", path)


def combine():
    """the data file: each portal's latest shard, plus the earlier records of portals without one this time."""
    shards = {}
    for fn in sorted(os.listdir(SHARDS)) if os.path.isdir(SHARDS) else []:
        if fn.endswith(".json"):
            try:
                d = json.load(open(os.path.join(SHARDS, fn), encoding="utf-8"))
            except ValueError:
                continue
            shards[d["host"]] = d
    old = existing()
    internal = {h for h in shards if not h.endswith("__external")}
    external = {h[: -len("__external")] for h in shards if h.endswith("__external")}
    keep = [r for ref, r in old.items() if (":ext:" in ref and ref.split(":")[0] not in external) or (":ext:" not in ref and ref.split(":")[0] not in internal)]
    rej_path = os.path.join(DATA, "rejected", f"{SOURCE}.json")
    old_rej = json.load(open(rej_path, encoding="utf-8")) if os.path.exists(rej_path) else []
    rejected = [r for d in shards.values() for r in d["rejected"]] + [r for r in old_rej if r["source_ref"].split(":")[0] not in shards]
    records = [rederive(r) for r in [r for d in shards.values() for r in d["records"]] + keep]
    # the same outside scholarship (Truman, Gates ...) is listed by many portals: kept once, with every portal that lists it
    merged, ext = [], {}
    for r in sorted(records, key=lambda x: x["source_ref"]):
        if not (r.get("details") or {}).get("external"):
            merged.append(r)
            continue
        k = norm_for_match(r.get("name"))
        if k in ext:
            ext[k]["details"]["listed_by"] = sorted(set(ext[k]["details"].get("listed_by", [])) | set(r["details"].get("listed_by", [])))
        else:
            ext[k] = r
    records = merged + list(ext.values())
    hosts = {r["source_ref"].split(":")[0] for r in records}
    write(SOURCE, {**META, "notes": f"{len(hosts)} university portals with public awards"}, records, rejected)


def external_pass(args):
    portals = json.load(open(PORTALS, encoding="utf-8"))
    if args.only:
        only = set(json.load(open(args.only)))
        portals = [p for p in portals if p["host"] in only]
    lock = threading.Lock()
    done = {"portals": 0, "rows": 0}

    def one(portal):
        f = Fetcher(delay=DELAY)
        try:
            rows, texts = external_rows(f, portal["host"])
        except (HTTPError, Blocked, Inactive):
            return
        mine, bad = [], []
        for row in rows:
            r, _ = convert(portal, row, None)
            r["source_ref"] = f"{portal['host']}:ext:{row['id']}"
            r["slug"] = r["slug"][:-6] + sha(r["source_ref"])[:6]
            r.update(provider_type="other", sponsor=None, institution=None, apply_url=row["visit"])
            r["details"] = {**r["details"], "external": True, "listed_by": [portal["host"]], "institution_ref": None,
                            "audience": "an outside scholarship this university lists for its students"}
            problems = check(r, texts.get(row["listing"]))
            (bad if problems else mine).append({"source_ref": r["source_ref"], "name": r["name"], "problems": problems} if problems else r)
        save_shard(f"{portal['host']}__external", mine, bad)
        with lock:
            done["portals"] += 1
            done["rows"] += len(rows)
            print(f"{portal['host']} external: {len(rows)} ({done['portals']}/{len(portals)} portals, {done['rows']} rows)", flush=True)

    with cf.ThreadPoolExecutor(WORKERS) as ex:
        list(ex.map(one, portals))
    combine()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--budget", type=int, default=10_000, help="award pages to read in full this run (the rest from their listing line)")
    ap.add_argument("--skip", help="a JSON list of portal hosts to leave out (another run is reading them)")
    ap.add_argument("--only", help="a JSON list of the portal hosts to read")
    ap.add_argument("--combine", action="store_true", help="only rebuild the data file from what's been read")
    ap.add_argument("--external", action="store_true", help="read each portal's list of outside scholarships (listing lines only)")
    args = ap.parse_args()
    if args.combine:
        combine()
        return
    if args.external:
        external_pass(args)
        return
    portals = json.load(open(PORTALS, encoding="utf-8"))
    if args.only:
        only = set(json.load(open(args.only)))
        portals = [p for p in portals if p["host"] in only]
    if args.skip:
        skip = set(json.load(open(args.skip)))
        portals = [p for p in portals if p["host"] not in skip]
    old = existing()
    lock = threading.Lock()
    left = {"pages": args.budget}
    stats = {"portals": 0, "listed": 0, "read": 0, "reused": 0, "listing_only": 0, "failed_portals": [], "inactive_portals": []}

    def take():
        with lock:
            if left["pages"] <= 0:
                return False
            left["pages"] -= 1
            return True

    def one(portal):
        f = Fetcher(delay=DELAY)
        try:
            rows, listing_texts = portal_rows(f, portal["host"])
        except Inactive:
            save_shard(portal["host"], [], [], inactive=True)
            with lock:
                stats["inactive_portals"].append(portal["host"])
            return
        except (HTTPError, Blocked) as e:  # its earlier records stay as they were
            with lock:
                stats["failed_portals"].append(f"{portal['host']}: {e}")
            return
        mine, bad = [], []
        for row in rows:
            ref = f"{portal['host']}:{row['id']}"
            prev = old.get(ref)
            same = prev and prev.get("details", {}).get("detail_read") and prev.get("amount_note") == row["award"] and \
                (prev.get("deadlines") or [{}])[0].get("label") in (row["deadline_text"], None)
            if same:  # read in full before and its listing line is unchanged today: seen again, not re-read
                mine.append({**prev, "checked_at": NOW})
                with lock:
                    stats["reused"] += 1
                continue
            d = None
            if take():
                try:
                    d = detail(f, portal["host"], row["id"])
                except (HTTPError, Blocked):
                    d = None
            r, page_text = convert(portal, row, d)
            problems = check(r, page_text) if page_text else check(r, listing_texts.get(row["listing"]))
            if problems and page_text:  # a quote the full page words differently: fall back to the listing's words
                r, _ = convert(portal, row, None)
                problems = check(r, listing_texts.get(row["listing"]))
            (bad if problems else mine).append({"source_ref": r["source_ref"], "name": r["name"], "problems": problems} if problems else r)
            with lock:
                stats["read" if d else "listing_only"] += 1
        save_shard(portal["host"], mine, bad)
        with lock:
            stats["portals"] += 1
            stats["listed"] += len(rows)
            print(f"{portal['host']}: {len(rows)} awards ({stats['portals']}/{len(portals)} portals, {stats['listed']} awards, {left['pages']} page budget left)", flush=True)

    t0 = time.time()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        futures = [ex.submit(one, p) for p in portals]
        for i, fut in enumerate(cf.as_completed(futures), 1):
            fut.result()
            if i % 15 == 0:
                combine()  # a checkpoint, so an interrupted run loses little
    combine()
    print(json.dumps({**stats, "minutes": round((time.time() - t0) / 60, 1)}), flush=True)


if __name__ == "__main__":
    main()

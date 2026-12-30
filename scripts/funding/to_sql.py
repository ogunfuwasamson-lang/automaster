"""data/funding (the collectors' files) -> SQL that loads them into Supabase, one file per source, idempotent.

For each source: its funding_sources row; every record upserted on (source_id, source_ref), so ids (and students'
matches in user_funding) survive a reload; my reviews from data/funding/reviews/<source>.jsonl applied on top (a fix
overrides the collected field, a rejection hides the record); records the source no longer lists marked
discontinued; universities linked to hed_institutions through details.institution_ref; the reviews themselves saved.

A source refreshed by collecting it again ("refresh": "collector" in its manifest line: a whole board, or lists read
from PDFs) gets no per-record check date, so the funding agent leaves its records to the refresh workflow.

Each file is for psql (psql -v ON_ERROR_STOP=1 -f FILE), and loads nothing when:
- the database already holds a newer collection of the source (a refresh loaded it): an older file never wins
- it has under 60% of the records loaded last time, which is more often a site that changed than awards that ended;
  psql -v force=1 loads it anyway.
Usage: python3 -I to_sql.py OUT_DIR [source ...]     (all sources in data/funding/sources.json when none named)
"""
import collections
import gzip
import hashlib
import json
import os
import re
import sys
import unicodedata
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "..", "data", "funding")
CHUNK = 500
COLS = ("name text, kind text, sponsor text, amount_note text, amount_usd integer, deadline date, eligibility text, intl_eligible boolean, url text, "
        "source_ref text, slug text, category text, provider_type text, provider_country text, host_countries text[], institution text, programmes text[], "
        "levels text[], fields text[], nationalities text[], nationalities_excluded text[], regions text[], domestic_only boolean, amount_min numeric, "
        "amount_max numeric, currency text, amount_period text, covers text[], full_funding boolean, awards_count integer, renewable boolean, "
        "duration_months integer, opens_on date, deadlines jsonb, rolling boolean, application_mode text, requirements jsonb, documents text[], "
        "description text, apply_url text, contact_emails text[], contact_phone text, status text, language text, details jsonb, evidence jsonb, "
        "source_url text, content_hash text, checked_at timestamptz, review_state text")
NAMES = [c.strip().split(" ")[0] for c in COLS.split(",")]
INT = {"amount_usd", "awards_count", "duration_months"}
q = lambda s: "null" if s is None else "'" + str(s).replace("'", "''") + "'"


def reviews_for(source):
    path = os.path.join(DATA, "reviews", f"{source}.jsonl")
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return sorted((json.loads(line) for line in f if line.strip()), key=lambda r: r["created_at"])


def apply_reviews(records, reviews):
    by_ref = {r["source_ref"]: r for r in records}
    for rv in reviews:
        r = by_ref.get(rv["source_ref"])
        if not r:
            continue
        if rv["outcome"] == "fixed":
            r.update(rv.get("fields") or {})
            r["review_state"] = "reviewed"
        elif rv["outcome"] == "ok":
            r["review_state"] = "reviewed"
        else:
            r["review_state"] = rv["outcome"]  # rejected or needs_review
    return records


def last_day(d):
    """the day a dated award is good until: its own closing date or, when the page gives none, the last day to apply for
    the place it depends on."""
    return d.get("deadline") or ((d.get("fill") or {}).get("requirements") or {}).get("place_by") or ""


def fill(r, own):
    """what the award's own page says, on a record from a list that left it empty. what the list does say stays, except its
    word for the kind of award when the page is more exact (a fee waiver), and the page's own advice is read first."""
    for k, v in own.items():
        if k in ("requirements", "details", "evidence"):
            r[k] = {**v, **(r.get(k) or {})}
        elif k == "covers":  # a list that names the flight and the visa and not the fee: what the page adds counts too
            r[k] = sorted({*(r.get(k) or []), *v})
        elif k == "description":
            said = (r.get("description") or "").strip()
            r[k] = said if v in said else " ".join(x for x in [v.rstrip(". ") + ".", said] if x)
        elif r.get(k) in (None, "", [], {}) or (k == "category" and r[k] == "scholarship"):
            r[k] = v


DAY = re.compile(r"\d{1,2} [A-Z][a-z]+ \d{4}")


def dates_settled(r):
    """some records are held back because the page their source reads didn't show their dates (Gates Cambridge gives them on
    another page than its front one). once the award's own page has given the date, nothing is left to doubt, so it's shown.
    a record held for anything else, an amount say, stays held."""
    d = r.get("details") or {}
    if r.get("review_state") == "needs_review" and d.get("unconfirmed") and all(DAY.fullmatch(x) for x in d["unconfirmed"]):
        r["review_state"] = "auto_verified"
        r["details"] = {k: v for k, v in d.items() if k not in ("unconfirmed", "review_note")}


def apply_dates(key, records):
    """this year's dates for awards whose own source gives none (src_open_calls.py found them on the official page):
    used while they're ahead, and never over a later date the source gives itself. an award whose round is over is
    closed until the day its next one may open, so nobody is sent to it in between."""
    path = os.path.join(DATA, "dates.json")
    if not os.path.exists(path):
        return 0
    with open(path, encoding="utf-8") as f:
        dates = json.load(f)
    today, n = date.today().isoformat(), 0
    for r in records:
        d = dates.get(f"{key}/{r['source_ref']}") or dates.get(f"{key}/*")
        if d and d.get("closed"):
            if d["until"] > today and (r.get("deadline") or "") < today:
                r.update(status="closed", rolling=False, evidence={**(r.get("evidence") or {}), "closed": d["words"], "closed_page": d["page"]})
                n += 1
            continue
        if not d or last_day(d) < today or (r.get("deadline") or "") >= today:
            continue
        if not d["deadline"]:  # its page says what it pays and what comes first, and not when its own form closes
            fill(r, d["fill"])
            n += 1
            continue
        r.update(opens_on=d["opens_on"], deadline=d["deadline"], rolling=False, status="upcoming" if (d["opens_on"] or "") > today else "open",
                 deadlines=[{"date": d["deadline"], "label": d["words"]}], evidence={**(r.get("evidence") or {}), "deadline": d["words"], "deadline_page": d["page"]})
        fill(r, d.get("fill") or {})
        dates_settled(r)
        n += 1
    return n


def row(r):
    out = {}
    for n in NAMES:
        v = r.get(n)
        if n in INT and v is not None:
            v = int(round(float(v)))
        out[n] = v
    return out


def source_sql(key, meta, records, reviews):
    src = f"(select id from public.funding_sources where key = {q(key)})"
    upd = ", ".join(f"{n} = excluded.{n}" for n in NAMES if n != "source_ref")
    out = ["begin;",
           "insert into public.funding_sources (key, name, url, publisher, source_type, terms, country, collected_at, records, notes) values "
           f"({q(key)}, {q(meta['name'])}, {q(meta['url'])}, {q(meta.get('publisher'))}, {q(meta['source_type'])}, {q(meta.get('terms'))}, "
           f"{q(meta.get('country'))}, {q(meta.get('collected_at'))}, {len(records)}, {q(meta.get('notes'))})\n"
           "on conflict (key) do update set name = excluded.name, url = excluded.url, publisher = excluded.publisher, source_type = excluded.source_type, "
           "terms = excluded.terms, country = excluded.country, collected_at = excluded.collected_at, records = excluded.records, notes = excluded.notes;"]
    names = ", ".join(NAMES)
    next_check = "null::timestamptz" if meta.get("refresh") == "collector" else "checked_at + interval '90 days'"
    for i in range(0, len(records), CHUNK):
        blob = json.dumps([row(r) for r in records[i:i + CHUNK]], ensure_ascii=False, separators=(",", ":"))
        assert "$fund$" not in blob
        out.append(f"insert into public.funding_opportunities ({names}, source_id, verified_at, next_check_at, updated_at)\n"
                   f"select {names}, {src}, case when review_state in ('auto_verified', 'reviewed') then checked_at end, {next_check}, now()\n"
                   f"from jsonb_to_recordset($fund${blob}$fund$::jsonb) as x({COLS})\n"
                   f"on conflict (source_id, source_ref) where source_id is not null do update set {upd}, verified_at = excluded.verified_at, "
                   "next_check_at = excluded.next_check_at, updated_at = now();")
    # what the source's file no longer holds has ended (or moved): kept, marked, never matched again. now() is this
    # transaction's start, so every row the upserts above touched has updated_at = now() and the rest are the gone ones
    out.append(f"update public.funding_opportunities set status = 'discontinued', next_check_at = null\n"
               f"where source_id = {src} and updated_at < now() and status is distinct from 'discontinued';")
    out.append("update public.funding_opportunities f set institution_id = h.id from public.hed_institutions h\n"
               f"where f.source_id = {src} and f.institution_id is null and f.details ? 'institution_ref'\n"
               "and h.registry = f.details->'institution_ref'->>'registry' and h.registry_id = f.details->'institution_ref'->>'id';")
    if reviews:
        blob = json.dumps([{"source_ref": r["source_ref"], "reviewer": r["reviewer"], "outcome": r["outcome"], "fields": r.get("fields") or {},
                            "notes": r.get("notes"), "created_at": r["created_at"]} for r in reviews], ensure_ascii=False, separators=(",", ":"))
        assert "$fund$" not in blob
        out.append("insert into public.funding_reviews (opportunity_id, reviewer, outcome, fields, notes, created_at)\n"
                   "select f.id, x.reviewer, x.outcome, x.fields, x.notes, x.created_at\n"
                   f"from jsonb_to_recordset($fund${blob}$fund$::jsonb) as x(source_ref text, reviewer text, outcome text, fields jsonb, notes text, created_at timestamptz)\n"
                   f"join public.funding_opportunities f on f.source_id = {src} and f.source_ref = x.source_ref\n"
                   "on conflict (opportunity_id, reviewer, created_at) do nothing;")
    # staff verdicts from the console's review queue (funding_reviews, reviewer staff:<id>) outlive a reload: the latest
    # one per record is put back over what the file says (src/app/api/admin/funding/review; the fields it may change)
    out.append("update public.funding_opportunities f set\n"
               "  review_state = case r.outcome when 'rejected' then 'rejected' when 'needs_review' then 'needs_review' else 'reviewed' end,\n"
               "  deadline = case when r.fields ? 'deadline' then (r.fields->>'deadline')::date else f.deadline end,\n"
               "  amount_min = case when r.fields ? 'amount_min' then (r.fields->>'amount_min')::numeric else f.amount_min end,\n"
               "  amount_max = case when r.fields ? 'amount_max' then (r.fields->>'amount_max')::numeric else f.amount_max end,\n"
               "  currency = case when r.fields ? 'currency' then r.fields->>'currency' else f.currency end,\n"
               "  status = case when r.fields ? 'status' then r.fields->>'status' else f.status end,\n"
               "  intl_eligible = case when r.fields ? 'intl_eligible' then (r.fields->>'intl_eligible')::boolean else f.intl_eligible end,\n"
               "  amount_usd = case when r.fields ?| array['amount_min', 'amount_max', 'currency'] then null else f.amount_usd end\n"
               "from (select distinct on (opportunity_id) opportunity_id, outcome, fields from public.funding_reviews\n"
               "      where reviewer like 'staff:%' order by opportunity_id, created_at desc) r\n"
               f"where f.id = r.opportunity_id and f.source_id = {src};")
    out.append("commit;")
    return "\n".join(guarded(key, meta, len(records), out))


def guarded(key, meta, count, statements):
    """The source's statements inside psql's \\if: run only when the database holds no newer collection of the source and
    the file hasn't shrunk below 60% of what was loaded last time (unless psql -v force=1)."""
    return ["\\if :{?force}", "\\else", "\\set force false", "\\endif",
            f"select coalesce(bool_or(collected_at > {q(meta.get('collected_at'))}::timestamptz), false) as fund_newer,",
            f"  coalesce(bool_or(records >= 50 and {count} < records * 0.6), false) and not :'force'::boolean as fund_shrunk",
            f"from public.funding_sources where key = {q(key)} \\gset",
            "\\if :fund_newer",
            f"\\echo '{key}: the database holds a newer collection than this file: not loaded'",
            "\\elif :fund_shrunk",
            f"\\echo '::warning::{key}: {count} records, under 60% of the last load: not loaded (psql -v force=1 loads it if the source really shrank)'",
            "\\else",
            *statements,
            "\\endif"]


def unique_slugs(records, source):
    """A record's slug is its name and 6 characters of a hash of source + source_ref (common.py), and slugs are unique
    across the catalog. A board where thousands of offers share one name ("Ausbildung 2027", 4,496 at the IHK) can give
    two of them the same 6 characters (7 Dec 2026: two IHK offers met at ausbildung-2027-b0d349 and the load stopped).
    Those, and only those, get 10 characters: every other slug, and its page, stays as it was."""
    counts = collections.Counter(r["slug"] for r in records)
    for r in records:
        if counts[r["slug"]] > 1:
            name = unicodedata.normalize("NFKD", r.get("name") or "").encode("ascii", "ignore").decode().lower()
            base = re.sub(r"[^a-z0-9]+", "-", name).strip("-")[:70].strip("-") or "award"
            r["slug"] = f"{base}-{hashlib.sha256((source + ':' + r['source_ref']).encode()).hexdigest()[:10]}"
    return records


# a university's award can be for students who are already there: "be completing your first year", "have completed at least
# 12 units", "a continuing student". someone who has yet to get in can't apply for those, so they're marked the way the
# University of Queensland's own list marks them, and lib/funding-catalog.ts keeps them off a new student's list. an
# award whose words also mention new students isn't marked
_N = r"(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|sixteen)"
_YEAR = r"(?:first|second|third|fourth|fifth|final|1st|2nd|3rd|4th|penultimate|last|later|clinical|honou?rs)"
_THERE = r"(?:current|continuing|existing|returning)\b[^.;\n]{0,40}\bstudents?\b(?![^.;\n]{0,30}\b(?:need|may|can|must)\b)"
ALREADY = re.compile("|".join([
    r"\b(?:is|are|be|students?|a) (?:a )?(?:currently|already) (?:be )?(?:enrol+ed|undertaking|completing|studying)\b",
    rf"\b(?:be|is|are) (?:a |an )?{_THERE}",
    rf"(?:^|[;:.])\W*(?:a |an )?{_THERE}",
    rf"\b(?:be|are|is) (?:completing|entering|undertaking|in|enrol+ed in) (?:your |their |the |a )*{_YEAR}[- ]years?\b(?! of (?:(?:a|an|your|their) |)(?:high|secondary|bachelor|undergraduate|first degree))",
    rf"\b(?:have|has|having) (?:successfully |already )?completed (?:at least |a minimum of |a total of |a minimum |between |the first |the |your |their |approximately )*{_N}\b[^.;\n]{{0,24}}\b(?:credit points?|units?|points|credits|years?|semesters?|terms?|trimesters?|subjects|courses)\b",
    r"\bbe enrol+ed in the doctor of (?:medicine|dental surgery|physiotherapy|veterinary medicine|optometry)\b",
    r"\bbe completing (?:a|your|their) degree in the faculty\b",
    r"\b(?:study|studies|degree|diploma|economics)\b[^.;\n]{0,110}\bat an overseas (?:university|institution)\b",  # for its own graduates who go abroad
]), re.I | re.M)
NEWCOMERS = re.compile(
    r"\bcommencing\b|\bnew (?:and|or|to)\b|\bnew students?\b|\bfuture (?:\w+ )?students?\b|\bprospective\b|\bapplicants?, or\b|\bexternal applicants?\b"
    r"|\bintend(?:ing)? to (?:enrol|start|commence|study)\b|\bwill be enrol+(?:ed|ing)\b|\bnot (?:be |have been )?(?:a |an )?(?:currently |previously |current |existing )"
    r"|\boffer (?:of|to|for)\b|\breceive(?:s|d)? an offer|\bhigh school|\bsecondary school|\byear 12\b", re.I)


# an award for the citizens of some countries says which in its own words ("be a citizen of Japan, South Korea, Taiwan
# or Thailand"). Australia's national list often leaves its own field for them empty, or names one of them, and the
# award then looked open to everybody (28 Dec 2026: about 40 did)
_places = json.load(open(os.path.join(HERE, "countries.json"), encoding="utf-8"))
_regions = json.load(open(os.path.join(HERE, "regions.json"), encoding="utf-8"))
_PLACE = {n.lower(): [code] for code, c in _places.items() for n in c["names"] if len(n) > 3 or n in ("USA",)}
_PLACE.update({"prc": ["CN"], "p.r. china": ["CN"], "png": ["PG"], "uae": ["AE"]})
_GROUP = [(r"(?:sub-saharan )?africa(?:n)?", "africa"), (r"asean", "asean"), (r"south[- ]?east asia(?:n)?", "asean"), (r"south asia(?:n)?", "south_asia"), (r"latin america(?:n)?", "latin_america"),
          (r"middle east(?:ern)?", "middle_east"), (r"(?:the )?(?:eu|european union|european)", "eu"), (r"(?:the )?pacific(?: islands?)?", "pacific")]
_GROUP = [(re.compile(rf"(?:any |all |the |eligible )*(?:countr(?:y|ies) (?:in|of|from|across|within) (?:the )?)?{rx}(?: region| regions| countries| nations| states)?(?![a-z])", re.I), k) for rx, k in _GROUP]
_NAMES = re.compile("(?:the )?(" + "|".join(re.escape(n) for n in sorted(_PLACE, key=len, reverse=True)) + r")(?![a-z])", re.I)
_CITIZEN = re.compile(r"(?<!who are )(?<!not a )(?<!not )\b(?:a |an )?(?:citizens?(?:hip)?(?: (?:or|and|and/or) permanent residents?)?|nationals?|passport holders?) (?:of|from) ", re.I)
_STUDENT = re.compile(r"\b(?:for|to|support|encourage|enable|assist|attract|reward|new|talented|outstanding|high-achieving|commencing|international|a) (?:a |an |new |talented |outstanding |high-achieving |commencing |prospective |international |eligible )*(?:students?|applicants?) (?:of|from) ", re.I)


def people_in(words):
    """the ISO codes of the countries an award's own words limit it to; [] when they name none"""
    out = set()
    for rx in (_CITIZEN, _STUDENT):
        for m in rx.finditer(words):
            at, found = m.end(), set()
            while True:
                step = re.compile(r"(?:\s|,|/|&|\band\b|\bor\b|\beither\b)*").match(words, at).end()
                hit = _NAMES.match(words, step)
                group = next(((g.match(words, step), k) for g, k in _GROUP if g.match(words, step)), None)
                if group and (not hit or group[0].end() > hit.end()):
                    found.update(_regions[group[1]])
                    at = group[0].end()
                elif hit:
                    found.update(_PLACE[hit.group(1).lower()])
                    at = hit.end()
                else:
                    break
            out |= found
        if out:
            break  # what it says about citizens decides; students "from" somewhere only when it says nothing about them
    return sorted(out)


def mark_people(records):
    """who a university's award is really for, from its own words: the countries it's limited to, and whether it's only
    for students who are already there"""
    n = 0
    for r in records:
        if r.get("provider_type") != "university" or r.get("intl_eligible") is not True:
            continue
        words = " ; ".join(x for x in (r.get("eligibility"), r.get("description")) if x)
        if ALREADY.search(words) and not NEWCOMERS.search(words):
            r["details"] = {**(r.get("details") or {}), "enrolment_status": "Current student"}
            n += 1
        said, had = set(people_in(words)) - set(r.get("host_countries") or []), set(r.get("nationalities") or [])
        if said and (not had or had < said):
            r["nationalities"] = sorted(said)
            n += 1
    return n


def prepared(key):
    """a source's records as they're loaded: its file or parts, the hand checks, one slug each, who each award is
    really for read from its own words, then this year's dates and the rounds that are over. load_api.py uses the same, so the two ways of loading can't differ."""
    parts = os.path.join(DATA, key)
    files = sorted(os.path.join(parts, n) for n in os.listdir(parts) if n.startswith("part-")) if os.path.isdir(parts) else []
    records = []
    for path in files or [os.path.join(DATA, f"{key}.jsonl.gz")]:  # a big source is split into parts
        with gzip.open(path, "rt", encoding="utf-8") as f:
            records.extend(json.loads(line) for line in f)
    reviews = reviews_for(key)
    records = unique_slugs(apply_reviews(records, reviews), key)
    mark_people(records)
    return records, reviews, apply_dates(key, records)


def main():
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    manifest = json.load(open(os.path.join(DATA, "sources.json"), encoding="utf-8"))
    keys = sys.argv[2:] or sorted(manifest)
    for key in keys:
        records, reviews, dated = prepared(key)
        path = os.path.join(out_dir, f"{key}.sql")
        with open(path, "w", encoding="utf-8") as f:
            f.write(source_sql(key, manifest[key], records, reviews))
        print(f"{key}: {len(records)} records, {len(reviews)} reviews{f', {dated} dated' if dated else ''} -> {path}")


if __name__ == "__main__":
    main()

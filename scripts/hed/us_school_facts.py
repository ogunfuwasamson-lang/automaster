"""Facts for US school pages, from IPEDS (U.S. Department of Education) via the Urban Institute's Education Data API.

Writes src/content/us-school-facts.json: one entry per IPEDS unitid, only the figures IPEDS reports for that school.
Nothing is estimated or filled in; a figure IPEDS doesn't hold for a school is simply absent, and the page leaves
that line off.

usage: python3 -I scripts/hed/us_school_facts.py scripts/hed/us-school-facts-unitids.txt > src/content/us-school-facts.json
  the unitids file: one IPEDS unitid per line (hed_institutions.registry_id of the US schools to cover). The
  "Fetch US school facts" workflow runs this when the script or the list changes on a branch and commits the result.
  Majors are stored as 6-digit CIP 2020 codes, with their official titles once in "cip".

Years: admissions, enrolment, tuition, costs, retention, graduation and completions from the 2023 IPEDS collection
(the 2023-24 academic year, fall 2023 enrolment); admissions requirements and test scores from 2022, the newest year
the API holds for that survey.
"""
import concurrent.futures as cf, csv, io, json, sys, time, urllib.request

API = "https://educationdata.urban.org/api/v1/college-university/ipeds/"
CIP_CSV = "https://nces.ed.gov/ipeds/cipcode/Files/CIPCode2020.csv"
YEAR, REQ_YEAR = 2023, 2022


def fetch(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "ivyward-data/1.0"}), timeout=90) as r:
                return r.read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def rows(endpoint, ids, extra=""):
    def chunk(part):
        out, url = [], f"{API}{endpoint}/?unitid={','.join(part)}{extra}"
        while url:
            j = json.loads(fetch(url))
            out += j.get("results") or []
            url = j.get("next")
        return out

    with cf.ThreadPoolExecutor(6) as ex:
        return [r for part in ex.map(chunk, [ids[i:i + 25] for i in range(0, len(ids), 25)]) for r in part]


def num(v):
    # IPEDS codes missing or not-applicable values as negatives
    return v if isinstance(v, (int, float)) and v >= 0 else None


# IPEDS admissions-requirement codes: 1 required, 3 considered but not required. Anything else is left out.
REQ = {1: "required", 3: "considered"}


def cip_titles():
    text = fetch(CIP_CSV).decode("utf-8-sig")
    out = {}
    for r in csv.DictReader(io.StringIO(text)):
        code = r["CIPCode"].strip('="')
        if len(code) == 7:  # 6-digit codes, "11.0701"
            out[int(code.replace(".", ""))] = r["CIPTitle"].strip().rstrip(".")
    return out


# completions award levels as the Education Data API codes them
AWARD = {7: "bachelor", 4: "associate"}


def build(ids):
    facts = {u: {} for u in ids}
    put = lambda u, k, v: facts[str(u)].setdefault(k, {}).update(v) if v else None

    for r in rows(f"admissions-enrollment/{YEAR}", ids, "&sex=99"):
        a, b = num(r.get("number_applied")), num(r.get("number_admitted"))
        if a and b is not None and a >= 20:
            put(r["unitid"], "admissions", {"rate": round(b / a, 3), "applied": a})

    for r in rows(f"admissions-requirements/{REQ_YEAR}", ids):
        d = {}
        if r.get("open_admissions_policy") == 1:
            d["open"] = True
        for k, f in [("satRW", "sat_crit_read"), ("satMath", "sat_math"), ("act", "act_composite")]:
            lo, hi = num(r.get(f"{f}_25_pctl")), num(r.get(f"{f}_75_pctl"))
            if lo and hi:
                d[k] = [lo, hi]
        if num(r.get("sat_percent_submitting")) is not None and (d.get("satRW") or d.get("satMath")):
            d["satSubmitting"] = r["sat_percent_submitting"]
        for k, f in [("toefl", "reqt_toefl"), ("essay", "reqt_personal_statement"), ("recommendations", "reqt_recommendations"), ("tests", "reqt_test_scores"), ("transcript", "reqt_hs_record")]:
            if r.get(f) in REQ:
                d[k] = REQ[r[f]]
        put(r["unitid"], "admissions", d)

    tuition = {}
    for r in rows(f"academic-year-tuition/{YEAR}", ids, "&level_of_study=1"):
        v = num(r.get("tuition_fees_ft"))
        if v:
            tuition[str(r["unitid"])] = max(v, tuition.get(str(r["unitid"]), 0))  # the highest rate: out-of-state
    for u, v in tuition.items():
        put(u, "cost", {"tuition": v})
    for r in rows(f"academic-year-room-board-other/{YEAR}", ids, "&level_of_study=1&living_arrangement=1"):
        u = str(r["unitid"])
        rb, books, other = num(r.get("room_board")), num(r.get("books_supplies")), num(r.get("exp_other"))
        d = {}
        if rb:
            d["roomBoard"] = rb
        if books:
            d["books"] = books
        if u in tuition and rb and books is not None and other is not None:
            d["total"] = tuition[u] + rb + books + other
        put(u, "cost", d)

    for r in rows(f"institutional-characteristics/{YEAR}", ids):
        d = {}
        if r.get("oncampus_housing") == 1:
            d["housing"] = True
            if r.get("oncampus_required") == 1:
                d["housingRequired"] = True
        put(r["unitid"], "campus", d)

    race = {}
    for r in rows(f"fall-enrollment/{YEAR}/undergraduate/race", ids, "&ftpt=99&degree_seeking=99&class_level=99&sex=99"):
        race.setdefault(str(r["unitid"]), {})[r["race"]] = num(r.get("enrollment_fall"))
    for u, by in race.items():
        total, nonres = by.get(99), by.get(8)  # 8: nonresident (international) students
        if total:
            put(u, "students", {"undergrads": total, **({"international": round(nonres / total, 3)} if nonres is not None else {})})

    for r in rows(f"student-faculty-ratio/{YEAR}", ids):
        if num(r.get("student_faculty_ratio")):
            put(r["unitid"], "students", {"perTeacher": r["student_faculty_ratio"]})

    for r in rows(f"fall-retention/{YEAR}", ids, "&ftpt=1"):
        v, n = num(r.get("retention_rate")), num(r.get("prev_cohort_adj"))
        if v is not None and n and n >= 20:
            put(r["unitid"], "outcomes", {"retention": v})

    for r in rows(f"grad-rates/{YEAR}", ids, "&race=99&sex=99&subcohort=99"):
        n, v = num(r.get("cohort_adj_150pct")), num(r.get("completion_rate_150pct"))
        if n and n >= 20 and v is not None:
            put(r["unitid"], "outcomes", {"graduation": v, "graduationYears": 6 if r.get("institution_level") == 4 else 3})

    titles = cip_titles()
    majors = {}
    for r in rows(f"completions-cip-6/{YEAR}", ids, "&race=99&sex=99&majornum=1"):
        lvl, cip, n = AWARD.get(r.get("award_level")), r.get("cipcode_6digit"), num(r.get("awards_6digit"))
        if lvl and n and cip in titles:
            majors.setdefault(str(r["unitid"]), {}).setdefault(lvl, set()).add(cip)
    used = set()
    for u, by in majors.items():
        facts[u]["majors"] = {k: sorted(v, key=lambda c: titles[c]) for k, v in by.items()}
        used.update(*by.values())

    return {u: f for u, f in sorted(facts.items()) if f}, {str(c): titles[c] for c in sorted(used)}


if __name__ == "__main__":
    ids = [l.strip() for l in open(sys.argv[1]) if l.strip().isdigit()]
    schools, cip = build(ids)
    out = {"source": {"name": "IPEDS, the U.S. Department of Education's college survey", "year": "2023-24", "requirementsYear": "2022-23"}, "cip": cip, "schools": schools}
    json.dump(out, sys.stdout, separators=(",", ":"), ensure_ascii=False)

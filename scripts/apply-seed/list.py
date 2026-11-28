"""the schools to research: the US institutions with the most international (nonresident) graduate students in
IPEDS fall enrolment, plus intl.tsv (the UK by HESA's international enrolment, the main other destinations), plus
any school Ivyward applicants already chose (extra.tsv, optional).
Usage: python3 -I list.py EF.csv HD.csv intl.tsv [extra.tsv] out.json [us_count]
"""
import csv, json, re, sys, urllib.parse

ef_path, hd_path, intl_path = sys.argv[1:4]
rest = sys.argv[4:]
extra_path = rest[0] if len(rest) >= 2 and rest[0].endswith(".tsv") else None
out_path = rest[1] if extra_path else rest[0]
us_count = int(rest[-1]) if rest[-1].isdigit() else 150


def rows(path):
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as f:
        yield from csv.DictReader(f)


def site(u):
    u = (u or "").strip()
    if not u:
        return ""
    if not u.lower().startswith("http"):
        u = "https://" + u
    p = urllib.parse.urlsplit(u)
    return f"https://{p.netloc.lower()}"


# EFALEVEL 12 = all graduate students; EFNRALT = U.S. nonresident (international) total
grad = {}
total = 0
for r in rows(ef_path):
    if r.get("EFALEVEL") == "12":
        n = int(r.get("EFNRALT") or 0)
        grad[r["UNITID"]] = n
        total += n
print(f"IPEDS graduate nonresident students, all institutions: {total:,}")

hd = {r["UNITID"]: r for r in rows(hd_path)}
top = sorted(grad.items(), key=lambda kv: -kv[1])
schools = []
for unitid, n in top:
    h = hd.get(unitid)
    if not h or not h.get("WEBADDR"):
        continue
    schools.append({
        "key": f"us-{unitid}", "country": "US", "name": h["INSTNM"], "website": site(h["WEBADDR"]),
        "city": h.get("CITY") or None, "state": h.get("STABBR") or None, "registry_id": unitid,
        "intl_grad_students": n, "rank_source": "IPEDS fall enrolment, graduate nonresident",
        "admissions_url": (h.get("ADMINURL") or "").strip() or None, "application_url": (h.get("APPLURL") or "").strip() or None,
    })
    if len(schools) >= us_count:
        break

def reg(website):
    host = urllib.parse.urlsplit(website).netloc.lower().split(":")[0]
    host = re.sub(r"^(www\d?|web)\.", "", host)
    parts = host.split(".")
    n = 3 if len(parts) >= 3 and parts[-2] in ("ac", "edu", "co", "com", "gov", "org") else 2
    return ".".join(parts[-n:])


seen = {reg(s["website"]) for s in schools}
for path, source in [(intl_path, None), (extra_path, "chosen by Ivyward applicants")]:
    if not path:
        continue
    with open(path, encoding="utf-8") as f:
        for line in f:
            if not line.strip() or line.startswith("#"):
                continue
            cells = line.rstrip("\n").split("\t")
            country, name, website = cells[0], cells[1], site(cells[2])
            if not website or reg(website) in seen:
                continue
            seen.add(reg(website))
            src = source or {"hesa": "HESA 2024/25 international students"}.get(cells[3] if len(cells) > 3 else "", "main destinations")
            schools.append({"key": f"{country.lower()}-{urllib.parse.urlsplit(website).netloc}", "country": country, "name": name, "website": website, "rank_source": src})

json.dump(schools, open(out_path, "w"), indent=1, ensure_ascii=False)
print(f"{len(schools)} schools -> {out_path}")

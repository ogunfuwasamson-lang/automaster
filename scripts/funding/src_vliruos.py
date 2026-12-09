"""VLIR-UOS ICP Connect scholarships (Flemish development cooperation, vliruos.be): full scholarships for English-taught
bachelor's and master's programmes at Flemish universities, for nationals and residents of its eligible countries in
Africa, Asia and Latin America. One record per programme: its own page names the university, whether it takes
scholarship holders in the current call, and its application window. The eligible countries are read from VLIR-UOS's
country list, what the scholarship covers and the age limits from its scholarships page. Pages come from the site's own
sitemap and links; robots.txt (Drupal's standard file) allows them.
Usage: python3 -I src_vliruos.py
"""
import os
import re
import sys

from bs4 import BeautifulSoup

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Blocked, Fetcher, HTTPError, check, clean, fields_in, html_text, iso, record, write

SOURCE = "vliruos"
BASE = "https://www.vliruos.be"
LIST = f"{BASE}/get-funded/study-scholarships"
COUNTRIES = f"{BASE}/icp-connect-scholarship-country-list"
META = {"name": "VLIR-UOS ICP Connect scholarships", "url": LIST, "publisher": "VLIR-UOS (Flemish Interuniversity Council, Belgian development cooperation)",
        "source_type": "government", "country": "BE", "terms": "robots.txt (Drupal standard) allows the pages; programme pages linked from the scholarships page"}
NAMES = {"DR Congo": "CD", "Palestine": "PS", "Vietnam": "VN", "Tanzania": "TZ", "Bolivia": "BO"}


def day(s):
    """dd/mm/yy as the pages write it."""
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})", (s or "").strip())
    if not m:
        return None  # "-": the call hasn't set it yet
    year = m.group(3) if len(m.group(3)) == 4 else f"20{m.group(3)}"
    return f"{year}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"


def lines_of(html):
    s = BeautifulSoup(html, "lxml")
    main = s.select_one("main") or s
    for t in main(["script", "style", "svg"]):
        t.decompose()
    return [clean(x) for x in main.get_text("\n", strip=True).split("\n") if clean(x)], main


def main():
    f = Fetcher(delay=1.5)
    overview = f.get(LIST)
    over_text = html_text(overview) or ""
    covers_m = re.search(r"VLIRUOS ICP Connect scholarships cover tuition fees, travel, insurance and living expenses \(board and lodging\)", over_text)
    age_m = re.search(r"Candidates for a bachelor or initial master programme cannot be older than 35[^.]*\.", over_text)
    country_html = f.get(COUNTRIES)
    country_lines, _ = lines_of(country_html)
    names = [x.lstrip("● ").strip() for x in country_lines if x.startswith("●")]
    codes = sorted({NAMES.get(n) or iso(n) for n in names if NAMES.get(n) or iso(n)})
    shared_text = f"{over_text}\n{html_text(country_html) or ''}"
    _, over_main = lines_of(overview)
    links = sorted({a["href"] for a in over_main.select('a[href^="/get-funded/"]') if re.match(r"/get-funded/(bachelor|master|international-master|advanced)", a["href"])})
    records, rejected = [], []
    for path in links:
        url = BASE + path
        try:
            html = f.get(url)
        except (HTTPError, Blocked) as e:
            rejected.append({"source_ref": path.split("/")[-1], "name": None, "problems": [str(e)]})
            continue
        lines, main_el = lines_of(html)
        title = next((x for x in lines if re.match(r"(Bachelor|Master|International Master|Advanced Master)", x)), None)
        org_line = next((x for x in lines if x.startswith("Organised by ") or x.startswith("English Programme at ")), None)
        org = re.sub(r"^(Organised by|English Programme at) ", "", org_line) if org_line else None
        duration = lines[lines.index(next(x for x in lines if x.endswith("Programme duration:"))) + 1] if any(x.endswith("Programme duration:") for x in lines) else None
        unavailable = any("not available for scholarship" in x.lower() for x in lines[:8])
        opens = day(lines[lines.index("Applications open:") + 1]) if "Applications open:" in lines else None
        dl_label = next((x for x in lines if x.endswith("Application deadline:")), None)
        deadline = day(lines[lines.index(dl_label) + 1]) if dl_label else None
        apply = next((a["href"] for a in main_el.select("a[href]") if a["href"].startswith("http") and "vliruos" not in a["href"]
                      and re.search(r"apply|application", a.get_text(" ", strip=True), re.I)), None)
        about = next((x for x in lines if len(x) > 150), None)
        level = "bachelor" if (title or "").startswith("Bachelor") else "master"
        r = record(
            SOURCE, path.split("/")[-1],
            name=f"VLIR-UOS ICP Connect scholarship: {title}" if title else None, url=url, apply_url=apply or url, source_url=url,
            sponsor="VLIR-UOS", provider_type="government", provider_country="BE", institution=org,
            host_countries=["BE"], levels=[level], fields=fields_in(f"{title} {about or ''}"), nationalities=codes,
            domestic_only=False, intl_eligible=True, category="scholarship", application_mode="direct",
            full_funding=bool(covers_m), covers=["tuition", "travel", "insurance", "stipend", "housing"] if covers_m else [],
            opens_on=opens, deadline=deadline, status="closed" if unavailable else None,
            eligibility=" ".join(x for x in [f"Nationals and residents of: {', '.join(names)}." if names else None, age_m.group(0) if age_m else None] if x),
            description=about, language="en",
            requirements={"max_age": 35 if level == "bachelor" else None},
            details={k: v for k, v in {"programme": title, "organised_by": org, "duration": duration if duration and duration != "-" else None, "not_in_current_call": unavailable or None,
                                       "covers_text": covers_m.group(0) if covers_m else None, "age_text": age_m.group(0) if age_m else None,
                                       "eligible_countries": names}.items() if v},
            evidence={k: v for k, v in {"name": title, "institution": org_line,
                                        "deadline": f"Application deadline: {lines[lines.index(dl_label) + 1]}" if dl_label else None,
                                        "covers": covers_m.group(0) if covers_m else None,
                                        "status": "Not available for scholarship" if unavailable else None}.items() if v},
            review_state="auto_verified",
        )
        bad = check(r, f"{html_text(html) or ''}\n{shared_text}")
        (rejected if bad else records).append({"source_ref": r["source_ref"], "name": r["name"], "problems": bad} if bad else r)
    write(SOURCE, META, records, rejected)
    print(f"programmes {len(links)}, kept {len(records)}, rejected {len(rejected)}, countries {len(codes)}, fetched {f.fetched}")


if __name__ == "__main__":
    main()

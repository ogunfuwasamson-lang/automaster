"""Finds universities' AcademicWorks scholarship portals (Blackbaud's hosted award listings: <name>.academicworks.com in the
US, .ca in Canada) by asking for each registered institution's likely portal address once. A portal answers with its
listing (200); an address no university uses is redirected to Blackbaud's product page (302). The result,
academicworks_portals.json, is committed, so later runs and sessions start from it instead of probing again.

Candidates come from the official registries already collected (IPEDS for the US, IRCC's DLI list and the university
domains list for Canada): the first label of each institution's web domain (aamu.edu -> aamu).
Usage: python3 -I academicworks_find.py US_IPEDS_JSON CA_DLI_JSON HIPO_WORLD_JSON [max]
"""
import json
import os
import re
import sys
import time

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import CACHE, UA, NOW  # noqa: E402

OUT = os.path.join(HERE, "academicworks_portals.json")
STATE = os.path.join(CACHE, "academicworks_probe.json")  # every address asked, so an interrupted run resumes
# "At least 2, but less than 4 academic years" is how IPEDS records most community colleges, which do run portals
DEGREES = {"Doctor's degree", "Master's degree", "Bachelor's degree", "Associate's degree", "Post-master's certificate", "Postbaccalaureate certificate",
           "At least 2, but less than 4 academic years"}
PAUSE = 0.8  # seconds between probes (one small request each)


GENERIC = {"www", "www1", "www2", "www3", "ww2", "web", "home", "my", "main", "portal", "site", "go"}


def stem(domain):
    """the institution's own label: "web.uri.edu" -> uri (a generic web subdomain is skipped), "aamu.edu" -> aamu."""
    d = re.sub(r"^(https?://)?", "", (domain or "").lower()).split("/")[0]
    labels = d.split(".") if d else []
    while len(labels) > 2 and labels[0] in GENERIC:
        labels = labels[1:]
    first = labels[0] if labels else ""
    return first if re.fullmatch(r"[a-z0-9][a-z0-9-]{1,40}", first) and first not in GENERIC else None


def candidates(ipeds_path, dli_path, hipo_path):
    out = {}
    for r in json.load(open(ipeds_path, encoding="utf-8")):
        if r.get("status") == "active" and r.get("highest_award") in DEGREES:
            s = stem(r.get("domain") or r.get("website"))
            if s:
                out.setdefault((s, "com"), {"stem": s, "tld": "com", "country": "US", "registry": "ipeds", "registry_id": r["registry_id"], "name": r["name"]})
    ca = []
    for r in json.load(open(dli_path, encoding="utf-8")):
        s = stem(r.get("domain") or r.get("website"))
        if s and re.search(r"universit|college|polytechnic|institute|école|cégep|cegep", (r.get("name") or "").lower()):
            ca.append((s, {"stem": s, "tld": "ca", "country": "CA", "registry": "ircc_dli", "registry_id": r.get("registry_id"), "name": r.get("name")}))
    for r in json.load(open(hipo_path, encoding="utf-8")):
        if r.get("alpha_two_code") == "CA":
            for d in r.get("domains") or []:
                s = stem(d)
                if s:
                    ca.append((s, {"stem": s, "tld": "ca", "country": "CA", "registry": None, "registry_id": None, "name": r.get("name")}))
    for s, row in ca:
        if (s, "ca") not in out or (row["registry"] and not out[(s, "ca")]["registry"]):
            out[(s, "ca")] = row
    return list(out.values())


def main():
    cands = candidates(*sys.argv[1:4])
    limit = int(sys.argv[4]) if len(sys.argv) > 4 else None
    state = json.load(open(STATE)) if os.path.exists(STATE) else {}
    found = {p["host"]: p for p in json.load(open(OUT))} if os.path.exists(OUT) else {}
    s = requests.Session()
    s.headers["User-Agent"] = UA
    todo = [c for c in cands if f"{c['stem']}.academicworks.{c['tld']}" not in state]
    print(f"{len(cands)} candidates, {len(todo)} to ask", flush=True)
    for i, c in enumerate(todo[:limit] if limit else todo, 1):
        host = f"{c['stem']}.academicworks.{c['tld']}"
        try:
            r = s.get(f"https://{host}/opportunities", allow_redirects=False, timeout=30)
            code = r.status_code
        except requests.RequestException as e:
            code = f"error: {type(e).__name__}"
        state[host] = code
        if code == 200:
            title = re.search(r"<title>([^<]*)</title>", r.text)
            found[host] = {**c, "host": host, "title": title.group(1).strip() if title else None, "found_at": NOW}
            print("found", host, "-", found[host]["title"], flush=True)
        if i % 100 == 0:
            json.dump(state, open(STATE, "w"))
            json.dump(sorted(found.values(), key=lambda p: p["host"]), open(OUT, "w"), indent=1, ensure_ascii=False)
            print(f"{i}/{len(todo)} asked, {len(found)} portals", flush=True)
        time.sleep(PAUSE)
    json.dump(state, open(STATE, "w"))
    json.dump(sorted(found.values(), key=lambda p: p["host"]), open(OUT, "w"), indent=1, ensure_ascii=False)
    print(f"done: {len(found)} portals", flush=True)


if __name__ == "__main__":
    main()

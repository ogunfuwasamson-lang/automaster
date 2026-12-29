"""data/funding -> Supabase through its API (migration 0043's functions), for when the SUPABASE_DB_URL secret isn't set.

Uses the deploy's own settings: the AGENT37_ENV secret (the app's env file) gives NEXT_PUBLIC_SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY, so no database password is needed anywhere. The same records, reviews and rules as
to_sql.py (it's imported for them): each source's row, its records upserted in batches, the ones its file no longer
holds marked discontinued, universities linked, then the reviews. The small sources go first, and one that fails doesn't
stop the others (29 Dec 2026: the largest timed out, and seven after it in the alphabet were never loaded); the run
still ends in an error that names it.
Usage: AGENT37_ENV=... python3 -I load_api.py [source ...]     (all sources in data/funding/sources.json when none named)
"""
import importlib.util
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("to_sql", os.path.join(HERE, "to_sql.py"))
to_sql = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(to_sql)

BATCH = 250  # records per call: about half a megabyte, well inside the API's limits and its statement timeout


def settings():
    env = {}
    for line in (os.environ.get("AGENT37_ENV") or "").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    # a separately saved key wins over the one inside AGENT37_ENV, as in the deploy
    url, key = env.get("NEXT_PUBLIC_SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        sys.exit("AGENT37_ENV has no NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY: nothing loaded")
    if os.environ.get("GITHUB_ACTIONS"):
        print(f"::add-mask::{key}")  # GitHub hides the whole secret, not a value cut out of it
    return url.rstrip("/"), key


class Failed(Exception):
    pass


def rpc(base, key, fn, args, tries=4):
    body = json.dumps(args, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    for n in range(tries):
        req = urllib.request.Request(f"{base}/rest/v1/rpc/{fn}", data=body, method="POST",
                                     headers={"apikey": key, "authorization": f"Bearer {key}", "content-type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                return json.loads(res.read() or b"null")
        except urllib.error.HTTPError as e:
            detail = e.read()[:300].decode("utf-8", "replace")
            if e.code < 500 and e.code != 429:
                raise Failed(f"{fn}: {e.code} {detail}")
            err = f"{e.code} {detail}"
        except (urllib.error.URLError, TimeoutError) as e:
            err = str(e)
        wait = 5 * 2 ** n
        print(f"  {fn}: {err}; trying again in {wait}s")
        time.sleep(wait)
    raise Failed(f"{fn}: gave up after {tries} tries")


def load(base, key, k, meta):
    records, reviews, dated = to_sql.prepared(k)
    src = rpc(base, key, "funding_load_source", {"p_key": k, "p_meta": meta, "p_records": len(records)})
    loaded = 0
    for i in range(0, len(records), BATCH):
        loaded += rpc(base, key, "funding_load_rows", {"p_source": src["id"], "p_rows": [to_sql.row(r) for r in records[i:i + BATCH]]}) or 0
    # what the file no longer holds, then the universities: in batches, inside the API's statement timeout
    gone = linked = 0
    while True:
        n = rpc(base, key, "funding_finish_source", {"p_source": src["id"], "p_started": src["at"], "p_limit": 1000}) or 0
        gone += n
        if n < 1000:
            break
    while any((r.get("details") or {}).get("institution_ref") for r in records):  # looking through 216,000 with none times out
        n = rpc(base, key, "funding_link_institutions", {"p_source": src["id"], "p_limit": 500}) or 0
        linked += n
        if n < 500:
            break
    saved = 0
    if reviews:
        saved = rpc(base, key, "funding_load_reviews", {"p_source": src["id"], "p_reviews": [
            {"source_ref": r["source_ref"], "reviewer": r["reviewer"], "outcome": r["outcome"], "fields": r.get("fields") or {},
             "notes": r.get("notes"), "created_at": r["created_at"]} for r in reviews]}) or 0
    print(f"{k}: {loaded} of {len(records)} records loaded, {dated} dated or closed by hand, {gone} marked discontinued, {linked} linked to their university, {saved} of {len(reviews)} reviews saved")


def main():
    base, key = settings()
    manifest = json.load(open(os.path.join(to_sql.DATA, "sources.json"), encoding="utf-8"))
    failed = []
    for k in sys.argv[1:] or sorted(manifest, key=lambda k: manifest[k].get("records") or 0):
        try:
            load(base, key, k, manifest[k])
        except Failed as e:
            failed.append(k)
            print(f"::error::{k}: not loaded, or only partly: {e}")
    if failed:
        sys.exit(f"{len(failed)} of the sources failed: {' '.join(failed)}")


if __name__ == "__main__":
    main()

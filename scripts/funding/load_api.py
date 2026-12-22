"""data/funding -> Supabase through its API (migration 0043's functions), for when the SUPABASE_DB_URL secret isn't set.

Uses the deploy's own settings: the AGENT37_ENV secret (the app's env file) gives NEXT_PUBLIC_SUPABASE_URL and
SUPABASE_SERVICE_ROLE_KEY, so no database password is needed anywhere. The same records, reviews and rules as
to_sql.py (it's imported for them): each source's row, its records upserted in batches, the ones its file no longer
holds marked discontinued, universities linked, then the reviews.
Usage: AGENT37_ENV=... python3 -I load_api.py [source ...]     (all sources in data/funding/sources.json when none named)
"""
import gzip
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
                sys.exit(f"{fn}: {e.code} {detail}")
            err = f"{e.code} {detail}"
        except (urllib.error.URLError, TimeoutError) as e:
            err = str(e)
        wait = 5 * 2 ** n
        print(f"  {fn}: {err}; trying again in {wait}s")
        time.sleep(wait)
    sys.exit(f"{fn}: gave up after {tries} tries")


def main():
    base, key = settings()
    manifest = json.load(open(os.path.join(to_sql.DATA, "sources.json"), encoding="utf-8"))
    keys = sys.argv[1:] or sorted(manifest)
    for k in keys:
        parts = os.path.join(to_sql.DATA, k)
        files = sorted(os.path.join(parts, n) for n in os.listdir(parts) if n.startswith("part-")) if os.path.isdir(parts) else []
        records = []
        for path in files or [os.path.join(to_sql.DATA, f"{k}.jsonl.gz")]:
            with gzip.open(path, "rt", encoding="utf-8") as f:
                records.extend(json.loads(line) for line in f)
        reviews = to_sql.reviews_for(k)
        records = to_sql.unique_slugs(to_sql.apply_reviews(records, reviews), k)
        src = rpc(base, key, "funding_load_source", {"p_key": k, "p_meta": manifest[k], "p_records": len(records)})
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
        while True:
            n = rpc(base, key, "funding_link_institutions", {"p_source": src["id"], "p_limit": 500}) or 0
            linked += n
            if n < 500:
                break
        saved = 0
        if reviews:
            saved = rpc(base, key, "funding_load_reviews", {"p_source": src["id"], "p_reviews": [
                {"source_ref": r["source_ref"], "reviewer": r["reviewer"], "outcome": r["outcome"], "fields": r.get("fields") or {},
                 "notes": r.get("notes"), "created_at": r["created_at"]} for r in reviews]}) or 0
        print(f"{k}: {loaded} of {len(records)} records loaded, {gone} marked discontinued, {linked} linked to their university, {saved} of {len(reviews)} reviews saved")


if __name__ == "__main__":
    main()

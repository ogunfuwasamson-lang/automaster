"""The quarterly refresh's plumbing (.github/workflows/refresh-funding.yml): each collector runs in a job of its own, so
what it wrote has to travel to the job that loads it.

pack OUT_DIR: after collectors ran in this checkout, copy the sources they wrote (compared with the committed
  data/funding/sources.json) into OUT_DIR: each source's data file or parts, its rejected list, and its manifest line.
unpack DIR...: in the load job, put each packed run back into data/funding (a source's old file and parts are removed
  first, so the loader reads only the new collection) and print the refreshed source keys, for to_sql.py.
Usage: python3 -I refresh.py pack OUT_DIR
       python3 -I refresh.py unpack DIR...
"""
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA = os.path.join(REPO, "data", "funding")
MANIFEST = os.path.join(DATA, "sources.json")


def committed_manifest():
    try:
        raw = subprocess.run(["git", "show", "HEAD:data/funding/sources.json"], cwd=REPO, capture_output=True, check=True, timeout=60).stdout
        return json.loads(raw)
    except (subprocess.SubprocessError, OSError, ValueError):
        return {}


def files_of(key, root=DATA):
    """The source's files under root, relative to it: its single file or its parts, and its rejected list."""
    out = []
    if os.path.exists(os.path.join(root, f"{key}.jsonl.gz")):
        out.append(f"{key}.jsonl.gz")
    parts = os.path.join(root, key)
    if os.path.isdir(parts):
        out += sorted(os.path.join(key, n) for n in os.listdir(parts) if n.startswith("part-"))
    if os.path.exists(os.path.join(root, "rejected", f"{key}.json")):
        out.append(os.path.join("rejected", f"{key}.json"))
    if key == "opencalls" and os.path.exists(os.path.join(root, "dates.json")):
        out.append("dates.json")  # this year's dates and closed rounds, for the other sources' awards
    return out


def pack(out_dir):
    before = committed_manifest()
    now = json.load(open(MANIFEST, encoding="utf-8"))
    changed = {k: v for k, v in now.items() if (before.get(k) or {}).get("collected_at") != v.get("collected_at")}
    os.makedirs(out_dir, exist_ok=True)
    for key, line in changed.items():
        # the manifest says which form the source is in now; a stale form left from the checkout isn't copied
        wanted = [f for f in files_of(key) if (f.startswith(key + os.sep) if line.get("parts", 1) > 1 else not f.startswith(key + os.sep))]
        for rel in wanted:
            dest = os.path.join(out_dir, rel)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            shutil.copy2(os.path.join(DATA, rel), dest)
    json.dump(changed, open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(" ".join(sorted(changed)) or "(no source written)")


def unpack(dirs):
    man = json.load(open(MANIFEST, encoding="utf-8"))
    keys = []
    for d in dirs:
        path = os.path.join(d, "manifest.json")
        if not os.path.exists(path):
            print(f"{d}: no manifest.json, skipped", file=sys.stderr)
            continue
        for key, line in json.load(open(path, encoding="utf-8")).items():
            single = os.path.join(DATA, f"{key}.jsonl.gz")
            if os.path.exists(single):
                os.remove(single)
            if os.path.isdir(os.path.join(DATA, key)):
                shutil.rmtree(os.path.join(DATA, key))
            for rel in files_of(key, d):
                dest = os.path.join(DATA, rel)
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                shutil.copy2(os.path.join(d, rel), dest)
            man[key] = line
            keys.append(key)
    tmp = MANIFEST + ".tmp"
    json.dump(dict(sorted(man.items())), open(tmp, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    os.replace(tmp, MANIFEST)
    print(" ".join(sorted(set(keys))))


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "pack":
        pack(sys.argv[2])
    elif len(sys.argv) >= 3 and sys.argv[1] == "unpack":
        unpack(sys.argv[2:])
    else:
        sys.exit(__doc__)

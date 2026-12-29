"""The sources whose records would be loaded differently from the way another checkout of this repository would load them,
on one line. load-funding.yml compares with the last commit it loaded: a push that adds a dozen awards then loads their
source alone, not all 318,000 records, in the database the site is using.
Usage: python3 -I changed.py OTHER_CHECKOUT
"""
import hashlib
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def prints(folder):
    """{source: a fingerprint of everything its load would send}"""
    spec = importlib.util.spec_from_file_location("to_sql", os.path.join(folder, "to_sql.py"))
    to_sql = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(to_sql)
    out = {}
    for k, meta in json.load(open(os.path.join(to_sql.DATA, "sources.json"), encoding="utf-8")).items():
        records, reviews, _ = to_sql.prepared(k)
        h = hashlib.sha256(json.dumps([meta, reviews], sort_keys=True).encode())
        for r in records:
            h.update(json.dumps(to_sql.row(r), sort_keys=True).encode())
        out[k] = h.hexdigest()
    return out


if __name__ == "__main__":
    before, now = prints(os.path.join(sys.argv[1], "scripts", "funding")), prints(HERE)
    print(" ".join(k for k in now if now[k] != before.get(k)))

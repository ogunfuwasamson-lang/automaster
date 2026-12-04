"""Claude's hand checks of collected records (README: Reviews).
  python3 -I review.py sample SOURCE [N] [SEED]      print N records with the fields to check against their evidence
  python3 -I review.py add SOURCE REF OUTCOME NOTES [FIELDS_JSON]
OUTCOME is ok, fixed, rejected or needs_review; FIELDS_JSON holds corrected values for a fix ({"amount_max": 5000}).
Reviews are appended to data/funding/reviews/SOURCE.jsonl and applied by to_sql.py on every load.
"""
import json
import os
import sys
from datetime import date, datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA, read, sample  # noqa: E402

OUTCOMES = {"ok", "fixed", "rejected", "needs_review"}


def show(source, n=8, seed=7):
    for r in sample(read(source), n, seed):
        print(f"== {r['source_ref']} | {r['name']} | {r['category']} | {r['provider_type']} | {r.get('sponsor')}")
        print(f"   amount {r.get('amount_min')}-{r.get('amount_max')} {r.get('currency')} {r.get('amount_period')} | evidence: {(r['evidence'].get('amount') or '')[:140]}")
        print(f"   deadline {r.get('deadline')} ({r['status']}) | levels {r['levels']} | fields {r['fields'][:5]} | nationalities {r['nationalities'][:8]}"
              f"{'...' if len(r['nationalities']) > 8 else ''} | intl {r.get('intl_eligible')} domestic {r.get('domestic_only')} | {r['review_state']}")
        print(f"   eligibility: {(r.get('eligibility') or '')[:300]}")
        print(f"   {r['url']}")


def add(source, ref, outcome, notes, fields=None):
    if outcome not in OUTCOMES:
        sys.exit(f"outcome must be one of {sorted(OUTCOMES)}")
    path = os.path.join(DATA, "reviews", f"{source}.jsonl")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    line = {"source_ref": ref, "reviewer": f"claude:{date.today().isoformat()}", "outcome": outcome, "fields": fields or {}, "notes": notes,
            "created_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat()}
    with open(path, "a", encoding="utf-8") as f:
        f.write(json.dumps(line, ensure_ascii=False, sort_keys=True) + "\n")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "sample":
        show(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 8, int(sys.argv[4]) if len(sys.argv) > 4 else 7)
    elif cmd == "add":
        add(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], json.loads(sys.argv[6]) if len(sys.argv) > 6 else None)
    else:
        print(__doc__)

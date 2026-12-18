"""Check every published decision against pinned observations without running MergeProof."""
from collections import Counter
from pathlib import Path
import json
import sys

here = Path(__file__).resolve().parent
results = Path(sys.argv[1]) if len(sys.argv) > 1 else here


def read(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def require(condition, context):
    # These are release checks. Python -O must never turn them off.
    if not condition:
        raise ValueError(f"Invalid replay at {context}")


prior = read(here.parent / "beta2/candidate.jsonl")
current = read(results / "decisions.jsonl")
seen = set()
changes = Counter()
limitations = Counter()
findings = flagged = 0
for old, new in zip(prior, current, strict=True):
    require(old["project"] == new["project"], old["project"])
    for before, after in zip(old["rows"], new["rows"], strict=True):
        sha, legacy, decision, count, reasons = after
        require(sha not in seen, sha)
        seen.add(sha)
        require([sha, legacy] == before[:2], sha)
        require(count == len(before[5]), sha)
        require(len(reasons) == len(set(reasons)), sha)
        require(set(reasons) <= {
            "gaps", "skipped", "diagnostics", "excluded", "recovered",
            "discoverySkipped", "unresolved", "ruleLimit"
        }, sha)
        require(bool(before[3]) == ("gaps" in reasons), sha)
        require(not before[4] or "skipped" in reasons, sha)
        if legacy == "BLOCK":
            expected = "BLOCK"
        elif reasons:
            expected = "INCOMPLETE"
        elif count:
            expected = "REVIEW"
        else:
            expected = "PASS"
        require(decision == expected, f"{sha}: expected {expected}, got {decision}")
        changes[f"{legacy} -> {decision}"] += 1
        limitations.update(reasons)
        findings += count
        flagged += count > 0

require(len(seen) == 2000 and len(prior) == 108, "corpus size")
stats = dict(projects=len(prior), attempts=len(seen), transitions=dict(changes),
             limitations=dict(limitations), findings=findings, withFindings=flagged)
require(stats == json.loads((results / "stats.json").read_text()), "stats.json")
print(json.dumps(stats, indent=2))

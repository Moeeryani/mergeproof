"""Check every published decision against pinned observations without running MergeProof."""
from collections import Counter
from pathlib import Path
import json
import sys

here = Path(__file__).resolve().parent
results = Path(sys.argv[1]) if len(sys.argv) > 1 else here


def read(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


prior = read(here.parent / "beta2/candidate.jsonl")
current = read(results / "decisions.jsonl")
seen = set()
changes = Counter()
limitations = Counter()
findings = flagged = 0
for old, new in zip(prior, current, strict=True):
    assert old["project"] == new["project"]
    for before, after in zip(old["rows"], new["rows"], strict=True):
        sha, legacy, decision, count, reasons = after
        assert sha not in seen
        seen.add(sha)
        assert [sha, legacy] == before[:2]
        assert count == len(before[5])
        assert len(reasons) == len(set(reasons))
        assert set(reasons) <= {
            "gaps", "skipped", "diagnostics", "excluded", "recovered",
            "discoverySkipped", "unresolved", "ruleLimit"
        }
        assert bool(before[3]) == ("gaps" in reasons)
        assert not before[4] or "skipped" in reasons
        if legacy == "BLOCK":
            expected = "BLOCK"
        elif reasons:
            expected = "INCOMPLETE"
        elif count:
            expected = "REVIEW"
        else:
            expected = "PASS"
        assert decision == expected, sha
        changes[f"{legacy} -> {decision}"] += 1
        limitations.update(reasons)
        findings += count
        flagged += count > 0

assert len(seen) == 2000 and len(prior) == 108
stats = dict(projects=len(prior), attempts=len(seen), transitions=dict(changes),
             limitations=dict(limitations), findings=findings, withFindings=flagged)
assert stats == json.loads((results / "stats.json").read_text())
print(json.dumps(stats, indent=2))

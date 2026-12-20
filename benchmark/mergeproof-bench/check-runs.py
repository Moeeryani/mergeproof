"""Check a fresh deep replay and optional tool comparison against the saved outcomes."""

import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent


def normalize(row):
    for key in ("ms", "peakKiB"):
        if not isinstance(row.pop(key), (int, float)):
            raise TypeError(f"Invalid cost measurement for {key}")
    return row


def audits(files):
    rows = []
    for path in files:
        for row in map(json.loads, path.read_text().splitlines()):
            normalize(row["before"])
            if row["after"] is not None:
                normalize(row["after"])
            rows.append(row)
    return sorted(rows, key=lambda r: (r["project"], r["sha"]))


def compare(path):
    return [normalize(row) for row in json.loads(path.read_text())["rows"]]


parser = argparse.ArgumentParser()
parser.add_argument("runs", nargs="+", type=Path, help="One or more deep audit shards")
parser.add_argument("--comparison", type=Path, help="Fresh compare.py output")
parser.add_argument("--rc3", action="store_true",
                    help="Require the documented RC.3 catch-scope difference")
args = parser.parse_args()
expected = audits([HERE / "audits.jsonl"])
if args.rc3:
    # One catch-local comparison left the module guard inventory. Keep the
    # original measurements intact and require every other observation.
    row, = (r for r in expected if r["project"] == "postcss/postcss-selector-parser"
            and r["sha"] == "e33e9bca3e9afd7ba07ffaad4fe0868d421dfb34")
    for phase, verdict in (("before", "REVIEW"), ("after", "PASS")):
        record = row[phase]
        if record["complete"] is not False or record["verdict"] != "INCOMPLETE":
            raise ValueError("Unexpected historical coverage baseline")
        record.update(complete=True, verdict=verdict)
    print("Requiring RC.3 scope change for", row["project"], row["sha"])
if audits(args.runs) != expected:
    raise ValueError("Deep audit replay differs")
print("Deep audit outcomes match")
if args.comparison:
    if compare(args.comparison) != compare(HERE / "compare.json"):
        raise ValueError("Tool comparison differs")
    print("Comparison outcomes match")

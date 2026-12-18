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
args = parser.parse_args()
if audits(args.runs) != audits([HERE / "audits.jsonl"]):
    raise ValueError("Deep audit replay differs")
print("Deep audit outcomes match")
if args.comparison:
    if compare(args.comparison) != compare(HERE / "compare.json"):
        raise ValueError("Tool comparison differs")
    print("Comparison outcomes match")

"""Check private kit reports for one OS. Never infer who ran a test from JSON."""
import argparse
import json
from pathlib import Path
import re
import sys

KIT = Path(__file__).resolve().parent
MAJORS = {20, 22, 24, 26}
FIELDS = {"schema", "platform", "arch", "node", "status", "candidate", "previous",
          "git", "python", "npm", "checks"}


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate key")
    return result


def version(value, prefix=""):
    if not re.fullmatch(prefix + r"[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}", value):
        raise ValueError("Invalid version")
    return tuple(map(int, value.removeprefix(prefix).split(".")))


def check(path, platform, pins):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 4096:
        raise ValueError("Invalid file")
    row = json.loads(path.read_bytes(), object_pairs_hook=unique)
    if (not isinstance(row, dict) or set(row) != FIELDS or type(row["schema"]) is not int
            or row["schema"] != 1 or row["platform"] != platform or row["status"] != "passed"
            or row["checks"] != ["global", "clean", "upgrade"]
            or any(row[key] != pin["sha256"] for key, pin in pins.items())
            or not re.fullmatch("[a-z0-9_]{2,16}", row["arch"])
            or version(row["git"]) < (2, 38, 0) or version(row["python"]) < (3, 10, 0)
            or version(row["npm"])[0] == 0):
        raise ValueError("Unexpected or incomplete report")
    major = version(row["node"], "v")[0]
    if major not in MAJORS:
        raise ValueError("Node outside release matrix")
    return major


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    versions = parser.add_mutually_exclusive_group()
    for rc in (3, 4, 5, 6, 7):
        versions.add_argument(f"--rc{rc}", dest="release", action="store_const",
                              const=rc, default=2, help=f"Use RC.{rc} and RC.{rc - 1}")
    parser.add_argument("platform", choices=("darwin", "win32", "linux"))
    parser.add_argument("reports", nargs="+", type=Path)
    args = parser.parse_args()
    profile = KIT / f"rc{args.release}" if args.release != 2 else KIT
    pins = json.loads((profile / "pins.json").read_text())
    seen = set()
    invalid = 0
    for index, path in enumerate(args.reports, 1):
        try:
            seen.add(check(path, args.platform, pins))
        except (OSError, TypeError, ValueError, RecursionError):
            # Avoid echoing untrusted filenames, fields or diagnostic messages.
            print(f"Report {index} needs manual review")
            invalid += 1
    print(pins["candidate"]["version"], args.platform, "install reports by Node major", sorted(seen))
    print("Missing", sorted(MAJORS - seen))
    return int(bool(invalid or MAJORS - seen))


if __name__ == "__main__":
    sys.exit(main())

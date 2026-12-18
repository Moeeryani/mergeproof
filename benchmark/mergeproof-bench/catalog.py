"""Project two version records into a single-active-package catalog, with a SQLite oracle."""

import json
import re
import sqlite3
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

import history

HERE = Path(__file__).resolve().parent


def versions(pin, cache):
    history.repo = cache / pin["project"].replace("/", "--")
    revisions = (
        history.git(
            "log",
            "--first-parent",
            "--format=%H",
            "-80",
            pin["tip"],
            "--",
            "package.json",
        )
        .decode()
        .split()
    )
    if not revisions:
        return
    with subprocess.Popen(
        ["git", "-C", history.repo, "cat-file", "--batch"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        env=history.ENV,
    ) as stream:
        history.batch = stream
        seen = set()
        for sha in revisions:
            obj = history.strict(history.blob(sha + ":package.json") or b"")
            if not obj or obj.get("private"):
                continue
            name, version = obj.get("name"), obj.get("version")
            if (
                isinstance(name, str)
                and re.fullmatch(r"[@\w./-]{1,214}", name, re.ASCII)
                and isinstance(version, str)
                and re.fullmatch(r"[0-9][\w.+-]{0,79}", version, re.ASCII)
                and (name, version) not in seen
            ):
                seen.add((name, version))
                yield [pin["project"], sha, name, version]
        stream.stdin.close()
        if stream.wait():
            raise RuntimeError("Git failed")


def pairs(records):
    # Rotate through projects before using a second pair from the same project.
    groups = defaultdict(list)
    for i, (p, _, name, _) in enumerate(records):
        groups[(p, name)].append(i)
    groups = list(groups.values())
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE active(name TEXT UNIQUE, version TEXT)")
    selected = set()
    for collision, count in [(True, 1000), (False, 5000)]:
        n = 0
        for shift in range(1, 81):
            for j, group in enumerate(groups):
                if collision and shift >= len(group):
                    continue
                a = group[0] if collision else group[shift % len(group)]
                b = group[shift] if collision else groups[(j + shift) % len(groups)][0]
                if records[a][1] == records[b][1] or tuple(sorted([a, b])) in selected:
                    continue
                db.execute("DELETE FROM active")
                db.execute("INSERT INTO active VALUES (?, ?)", records[a][2:])
                try:
                    db.execute("INSERT INTO active VALUES (?, ?)", records[b][2:])
                    duplicate = False
                except sqlite3.IntegrityError:
                    duplicate = True
                if duplicate == collision:
                    selected.add(tuple(sorted([a, b])))
                    yield [a, b, duplicate]
                    n += 1
                    if n == count:
                        break
            if n == count:
                break
        if n != count:
            raise ValueError("Insufficient unique input pairs")
    db.close()


if __name__ == "__main__":
    if sys.argv[1] == "--verify":
        stored = json.loads((HERE / "catalog.json").read_text())
        if list(pairs(stored["records"])) != stored["pairs"]:
            raise ValueError("catalog label drift")
        print("SQLite verified all catalog pairs")
    else:
        records = []
        for pin in json.loads((HERE / "pins.json").read_text()):
            records.extend(versions(pin, Path(sys.argv[1]).resolve()))
        selected = list(pairs(records))
        print(
            '{"records":['
            + ",\n".join(map(json.dumps, records))
            + '],\n"pairs":['
            + ",\n".join(map(json.dumps, selected))
            + "]}"
        )

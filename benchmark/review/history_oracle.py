"""Independent recorded-tree observations using only Git and the Python stdlib."""
import collections
import json
from pathlib import Path
import re
import subprocess
import sys

here = Path(__file__).resolve().parent
cache = Path(sys.argv[1]).resolve()
pins = json.loads((here.parent / "bench/merges.json").read_text())
labels = []
totals = collections.Counter()


def git(*args):
    return subprocess.check_output(["git", "-C", repo, *args])


def marker(data):
    # Look for three consecutive matching delimiter tokens in the right order.
    if b"<<<<<<<" not in data:
        return None
    tokens = []
    for n, line in enumerate(data.decode("utf-8-sig", "replace").splitlines(), 1):
        token = re.fullmatch(r"(<{7,}|={7,}|>{7,})(?:[ \t].*)?", line)
        if token:
            tokens.append((n, token[1]))
            if len(tokens) >= 3:
                (start, a), (_, b), (_, c) = tokens[-3:]
                if a[0] == "<" and b == "=" * len(a) and c == ">" * len(a):
                    return start
    return None


def contract(oid):
    value = json.loads(git("cat-file", "blob", oid).decode("utf-8-sig"))
    if type(value) is not dict:
        raise ValueError("nonobject")
    return value


for pin in pins:
    repo = cache / pin["project"].replace("/", "--")
    for actual, target, source in pin["merges"]:
        totals["attempts"] += 1
        if "--all-bases" not in sys.argv and len(git("merge-base", "--all", target, source).splitlines()) != 1:
            totals["unsupported"] += 1
            continue
        raw = git("diff-tree", "-r", "--no-renames", "--raw", "--no-abbrev",
                  "-z", target, actual).split(b"\0")[:-1]
        for header, path in zip(raw[::2], raw[1::2], strict=True):
            before, after, old, new, kind = header.decode().split()
            name = path.decode()
            p = Path(name)
            if p.name == "package.json" and kind == "D":
                labels.append([actual, "manifest-removed", name])
            if p.name == "package.json" and kind == "M":
                try:
                    a, b = contract(old), contract(new)
                except ValueError:
                    totals["invalidManifest"] += 1
                    continue
                for key in ("engines", "main", "type", "peerDependencies", "exports"):
                    totals["packageFields"] += 1
                    if ((key in a) != (key in b) or a.get(key) != b.get(key)):
                        labels.append([actual, "package-contract", name, key])
            if (kind == "M" and p.parent.name.lower() in {"migration", "migrations", "versions"}
                    and re.match(r"[0-9]+[-_]", p.name)
                    and p.suffix.lower() in {".sql", ".js", ".ts", ".py"}):
                labels.append([actual, "migration-edit", name])
            if after.startswith("100") and p.suffix.lower() in {
                ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts", ".json",
                ".yaml", ".yml", ".go", ".rs", ".py", ".rb", ".php", ".java", ".sql",
                ".css", ".html", ".cs", ".cpp", ".c", ".h", ".kt", ".swift", ".vue", ".svelte"
            }:
                data = git("cat-file", "blob", new)
                totals["markerFiles"] += 1
                start = marker(data)
                if start:
                    labels.append([actual, "committed-conflict", name, start])
print(json.dumps(dict(counts={'unsupported': 0, **totals}, labels=sorted(labels)), indent=2))

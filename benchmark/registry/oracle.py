"""Ground truth from Git trees and Python's JSON parser, independent of MergeProof."""

import functools, itertools, json, pathlib, subprocess, sys

repo = pathlib.Path(sys.argv[1]).resolve()
here = pathlib.Path(__file__).parent


def git(*args, data=None):
    return subprocess.check_output(
        ["git", "-C", repo, *args], input=data, stderr=subprocess.DEVNULL
    )


fields = ["name", "shortName"]
objects = {}


@functools.lru_cache(maxsize=48)
def records(ref):
    entries = {}
    for line in git("ls-tree", "-r", ref, "_data/chains").splitlines():
        meta, path = line.split(b"\t")
        if path.endswith(b".json"):
            entries[path.decode()] = meta.split()[2]
    todo = list(set(entries.values()) - objects.keys())
    if todo:
        raw = git("cat-file", "--batch", data=b"\n".join(todo) + b"\n")
        start = 0
        for oid in todo:
            end = raw.index(b"\n", start)
            name, kind, n = raw[start:end].split()
            if name != oid or kind != b"blob":
                raise RuntimeError("unexpected Git response")
            start = end + 1
            doc = json.loads(raw[start : start + int(n)])
            objects[oid] = tuple(doc.get(k) for k in fields)
            start += int(n) + 1
    if len(entries) < 100:
        raise ValueError("too few documents")
    return {file: objects[oid] for file, oid in entries.items()}


def pairs(snapshot):
    result = set()
    for i, field in enumerate(fields):
        owners = {}
        for path, row in snapshot.items():
            value = row[i]
            if not isinstance(value, str) or not value:
                raise ValueError("missing name")
            owners.setdefault(value, []).append(path)
        for paths in owners.values():
            for a, b in itertools.combinations(sorted(paths), 2):
                result.add((field, a, b))
    return result


def label(target, source):
    base = git("merge-base", "--all", target, source).decode().split()
    if len(base) != 1 or base[0] in (target, source):
        raise ValueError("not divergent")
    tree = git("merge-tree", "--write-tree", target, source).decode().strip()
    b, t, s, m = [records(ref) for ref in (base[0], target, source, tree)]
    if b == t or b == s or t == m or s == m:
        raise ValueError("no two-sided change")
    if any(pairs(r) for r in (b, t, s)):
        raise ValueError("invalid baseline")
    return dict(
        target=target,
        source=source,
        tree=tree,
        expected=[list(x) for x in sorted(pairs(m))],
    )


if __name__ == "__main__":
    pins = json.loads((here / "cases.json").read_text())
    for i, item in enumerate(pins):
        for ref, pr in item["pulls"].items():
            if subprocess.run(
                ["git", "-C", repo, "cat-file", "-e", ref + "^{commit}"],
                stderr=subprocess.DEVNULL,
            ).returncode:
                git("fetch", "--no-tags", "origin", "refs/pull/" + str(pr) + "/head")
        if label(item["target"], item["source"]) != {
            k: v for k, v in item.items() if k != "pulls"
        }:
            raise RuntimeError(f"Wrong label at row {i}")
    print(len(pins), "trees and independent labels verified")

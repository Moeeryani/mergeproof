"""Check replay coverage, aggregate scores and verify extra alerts post hoc."""

from oracle import git, here
import collections, json, sys

cases = json.loads((here / "cases.json").read_text())
rows = sorted(
    (json.loads(line) for path in sys.argv[2:] for line in open(path)),
    key=lambda r: r["i"],
)
if [r["i"] for r in rows] != list(range(len(cases))):
    raise ValueError("missing or duplicate rows")
if len({c["tree"] for c in cases}) != len(cases):
    raise ValueError("duplicate candidates")
stats = collections.Counter()
seen = set()
for row, case in zip(rows, cases):
    if not row["ok"]:
        raise ValueError(row)
    keys = {tuple(v[1:]) for v in case["expected"]}
    if seen & keys:
        raise ValueError("repeated conflicting file pair")
    seen.update(keys)
    stats["positive" if keys else "controls"] += 1
    stats["scoredPairsByField"] += len(case["expected"])
    stats["auditsWithGaps"] += bool(row["gaps"])
    stats["auditsWithSkippedBaseData"] += bool(row["skipped"])
    for rule, field, file, other in row["extra"]:
        if rule == "identifier-collision" and field == "chainId":

            def value(ref, path):
                import subprocess

                try:
                    raw = git("show", ref + ":" + path)
                except subprocess.CalledProcessError:
                    return None
                return json.loads(raw).get(field)

            def duplicate(ref):
                x = value(ref, file)
                return x is not None and x == value(ref, other)

            if [duplicate(case[k]) for k in ["target", "source", "tree"]] != [
                False,
                False,
                True,
            ]:
                raise ValueError(row)
            stats["additionalChainIdPairs"] += 1
        elif rule == "case-collision":
            names = (
                git("ls-tree", "-rz", "--name-only", case["tree"]).decode().split("\0")
            )
            if not any(n != file and n.lower() == file.lower() for n in names):
                raise ValueError(row)
            stats["additionalPathOverlaps"] += 1
        else:
            raise ValueError(row)
stats["uniqueFilePairs"] = len(seen)
print(json.dumps(stats, indent=2))

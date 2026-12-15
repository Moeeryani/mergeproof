"""Replay pinned public history. Never import code from a tested repository."""
import ast
import collections
import json
import os
from pathlib import Path
import resource
import subprocess
import sys
import time

from django.db.migrations.graph import MigrationGraph

HERE = Path(__file__).resolve().parent
CLI = HERE.parent / "skills/mergeproof/scripts/cli.mjs"
CACHE = Path(sys.argv[1]).resolve()
CACHE.mkdir(exist_ok=True, parents=True)
PINS = json.loads((HERE / "scale-pins.json").read_text())
results = []
timings = []


def git(*args):
    return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()


def run(source, target, actual=None):
    command = ["node", str(CLI), "audit", source, target, "--deep", "--json"]
    if actual:
        command += ["--actual", actual]
    start = time.monotonic()
    task = subprocess.run(command, cwd=repo, capture_output=True, text=True)
    if not task.stdout:
        raise RuntimeError(task.stderr)
    r = json.loads(task.stdout)
    timings.append((project, source, round((time.monotonic()-start)*1000)))
    return r


def leaves(rev, directory, app):
    # Evaluate only literal dependency tuples via Python AST. Keep originals
    # for squashed migrations whose complete pre-squash lineage is present.
    graph = MigrationGraph()
    parents = {}
    for name in git("ls-tree", "-r", "--name-only", rev, directory).splitlines():
        path = Path(name)
        if not path.name[0].isdigit() or path.suffix != ".py":
            continue
        module = ast.parse(git("show", rev + ":" + name))
        cls = next(x for x in module.body if isinstance(x, ast.ClassDef) and x.name == "Migration")
        attrs = {a.targets[0].id: a.value for a in cls.body
                 if isinstance(a, ast.Assign) and isinstance(a.targets[0], ast.Name)}
        if "replaces" in attrs:
            for _, original in ast.literal_eval(attrs["replaces"]):
                git("cat-file", "-e", rev + ":" + directory + "/" + original + ".py")
            continue
        key = (app, path.stem)
        graph.add_node(key, None)
        parents[key] = []
        for pair in attrs["dependencies"].elts:
            if isinstance(pair, ast.Tuple) and isinstance(pair.elts[0], ast.Constant) and pair.elts[0].value == app:
                parents[key].append(ast.literal_eval(pair))
    for node, dependencies in parents.items():
        for dep in dependencies:
            graph.add_dependency("fixture", node, dep)
    graph.validate_consistency()
    graph.ensure_not_cyclic()
    return sorted(n for _, n in graph.leaf_nodes(app))


def identifiers(rev, field):
    # Parse every top-level registry document independently, in a single batch.
    rows = git("ls-tree", "-r", rev, "_data/chains").splitlines()
    ids = [line.split()[2] for line in rows if line.endswith(".json")]
    raw = subprocess.check_output(["git", "cat-file", "--batch"], cwd=repo,
                                  input=("\n".join(ids)+"\n").encode())
    values = collections.Counter()
    pos = 0
    for oid in ids:
        end = raw.index(b"\n", pos)
        actual, kind, size = raw[pos:end].split()
        assert actual.decode() == oid and kind == b"blob"
        pos = end+1
        data = json.loads(raw[pos:pos+int(size)])
        pos += int(size)+1
        if field in data:
            values[data[field]] += 1
    assert len(values) > 100
    return sorted(k for k,v in values.items() if v > 1)


for pin in PINS:
    project = pin["project"]
    repo = CACHE / project.split("/")[-1]
    if not repo.exists():
        subprocess.run(["git", "clone", "--bare", "--single-branch", "--no-tags",
                        "https://github.com/"+project+".git", str(repo)], check=True)
    git("cat-file","-e",pin["tip"]+"^{commit}")
    for sha in pin.get("updates", []):
        row = run(sha, sha+"^")
        results.append(dict(project=project, kind="scale", commit=sha, verdict=row["verdict"],
                            scan=row.get("importScan"), gaps=row["gaps"], findings=len(row["findings"])))
    for case in pin["merges"]:
        m, fix, dr, app = (case[k] for k in ("merge","fix","directory","app"))
        a,b = git("show","-s","--format=%P",m).split()
        git("merge-base", "--is-ancestor", m, fix)
        before = run(b,a)
        after = run(fix,fix+"^")
        assert before["tree"] == git("rev-parse", m+"^{tree}") and not before["conflicts"]
        observed = {k:leaves(v,dr,app) for k,v in dict(base=before["base"],target=a,source=b,candidate=m,fix=fix).items()}
        assert [len(x) for x in observed.values()] == [1,1,1,2,1], observed
        alarms = [f for f in before["findings"] if f["rule"]=="migration-leaves" and f["file"]==dr]
        assert len(alarms)==1 and all(alarms[0]["leaves"][k]==observed[k] for k in ("base","source","target","candidate"))
        assert not any(f["rule"] in ("migration-leaves","migration-order") and f["file"].startswith(dr) for f in after["findings"])
        results.append(dict(project=project,kind="recorded",merge=m,fix=fix,leaves=observed,tree=before["tree"],gaps=before["gaps"]+after["gaps"]))
    for case in pin.get("replays", []):
        source,target,field = (case[k] for k in ("source","target","field"))
        if subprocess.run(["git","cat-file","-e",source],cwd=repo,stderr=subprocess.DEVNULL).returncode:
            git("fetch","--no-tags","origin","refs/pull/"+str(case["pr"])+"/head")
        r=run(source,target)
        tree=git("merge-tree","--write-tree",target,source)
        assert r["tree"]==tree and not r["conflicts"]
        dupes=[identifiers(ref,field) for ref in (target,source,tree)]
        new=set(dupes[2])-set(dupes[0])-set(dupes[1])
        assert len(new)==1,dupes
        assert any(f["rule"]=="identifier-collision" and f["field"]==field for f in r["findings"])
        results.append(dict(project=project,kind="replay",**case,tree=tree,duplicates=dupes,newDuplicates=sorted(new),gaps=r["gaps"]))
    print(project, len(results), file=sys.stderr)
print("CLI ms",sum(x[2] for x in timings),"peak child RSS KiB on Linux",resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss,file=sys.stderr)
print(json.dumps(results,indent=2))

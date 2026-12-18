"""Check the identity of marker findings, their recorded tree and subsequent edits."""

import hashlib
import json
import subprocess
import sys
from pathlib import Path

from history import ENV, HERE, first_marker

cache = Path(sys.argv[1]).resolve()
cli = HERE.parents[1] / "skills/mergeproof/scripts/cli.mjs"


def git(*args):
    return subprocess.check_output(["git", "-C", repo, *args], env=ENV)


for p in map(json.loads, (HERE / "history.jsonl").read_text().splitlines()):
    repo = cache / p["project"].replace("/", "--")
    for sha, target, source, _, _, _, markers, *_ in p["merges"]:
        if not markers:
            continue
        files = {
            hashlib.sha256(k).hexdigest(): k.decode()
            for k in git(
                "diff", "--name-only", "--no-renames", "-z", target, sha
            ).split(b"\0")
        }
        if git("show", "-s", "--format=%P", sha).decode().split() != [target, source]:
            raise ValueError("parent order")
        run = subprocess.run(
            [
                "node",
                cli,
                "audit",
                source,
                target,
                "--actual",
                sha,
                "--evidence",
                "--json",
            ],
            cwd=repo,
            env=ENV,
            capture_output=True,
            check=False,
        )
        if run.returncode not in {0, 1, 2, 3}:
            run.check_returncode()
        r = json.loads(run.stdout)
        if r["tree"] != git("rev-parse", sha + "^{tree}").decode().strip():
            raise ValueError("recorded tree")
        hits = {
            (f["file"], f["line"])
            for f in r["findings"]
            if f["rule"] == "committed-conflict"
        }
        for key, line in markers:
            path = files[key]
            if first_marker(git("show", sha + ":" + path)) != line:
                raise ValueError("marker moved")
            # A disappearance proves a textual repair only. Ignore file deletions.
            later = (
                git(
                    "log",
                    "--ancestry-path",
                    "--reverse",
                    "--topo-order",
                    "--format=%H",
                    sha + ".." + p["tip"],
                    "--",
                    path,
                )
                .decode()
                .splitlines()
            )
            fix = None
            for child in later[:20]:
                if not git("ls-tree", child, "--", path):
                    continue
                if first_marker(git("show", child + ":" + path)) is not None:
                    continue
                parent = child + "^1"
                if not git("ls-tree", parent, "--", path) or not first_marker(
                    git("show", parent + ":" + path)
                ):
                    continue
                ancestry = subprocess.run(
                    ["git", "-C", repo, "merge-base", "--is-ancestor", sha, parent],
                    env=ENV,
                    check=False,
                )
                if ancestry.returncode != 1:
                    ancestry.check_returncode()
                else:
                    continue
                fix = child
                break
            print(
                json.dumps(
                    {
                        "project": p["project"],
                        "sha": sha,
                        "path": path,
                        "line": line,
                        "found": (path, line) in hits,
                        "verdict": r["verdict"],
                        "conflict": path in r["conflicts"],
                        "repair": fix,
                    }
                ),
                flush=True,
            )

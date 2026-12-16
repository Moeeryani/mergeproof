"""Replay recorded fixes and verify migration graphs without importing project code."""

import json, sys, subprocess
from pathlib import Path
from django.db.migrations.exceptions import NodeNotFoundError

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from django_reference import leaves

cli = here.parents[1] / "skills/mergeproof/scripts/cli.mjs"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()


def scan(*args):
    run = subprocess.run(
        ["node", cli, "audit", *args, "--deep", "--json"],
        cwd=repo,
        capture_output=True,
        text=True,
    )
    if not run.stdout:
        raise ValueError(run.stderr)
    return json.loads(run.stdout)


for item in json.loads((here / "repairs.json").read_text()):
    repo = Path(sys.argv[1]).resolve() / item["project"].replace("/", "--")
    m, fix, dr, app, rule = [
        item[k] for k in ["broken", "fix", "directory", "app", "rule"]
    ]
    git("merge-base", "--is-ancestor", m, fix)
    parents = git("show", "-s", "--format=%P", m).split()
    if len(parents) == 2:
        a, b = parents
        before = scan(b, a, "--actual", m)
        counts = [len(leaves(git, r, dr, app)) for r in [before["base"], a, b, m, fix]]
        assert counts == [1, 1, 1, 2, 1], counts
    else:
        before = scan(m, m + "^")
        assert len(leaves(git, m + "^", dr, app)) == len(leaves(git, fix, dr, app)) == 1
        try:
            leaves(git, m, dr, app)
        except NodeNotFoundError as e:
            assert e.node == (app, "0010_auto_20171001_0439")
        else:
            raise AssertionError("missing dependency expected")
    assert before["tree"] == git("rev-parse", m + "^{tree}")
    after = scan(fix, fix + "^")

    def match(r):
        return [
            x
            for x in r["findings"]
            if x["rule"] == rule and (x["file"] == dr or x["file"].startswith(dr + "/"))
        ]

    assert len(match(before)) == 1 and not match(after), (
        m,
        match(before),
        match(after),
    )
    print(
        json.dumps(
            dict(
                commit=m,
                conflicts=len(before["conflicts"]),
                delta=before.get("resolutionDelta"),
                states=match(before)[0]["states"],
                fixed=True,
                gaps=before["gaps"] + after["gaps"],
            )
        ),
        flush=True,
    )

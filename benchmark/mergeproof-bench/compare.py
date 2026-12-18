"""Linux comparison. Capture process cost with wait4. No services or uploads."""

import json
import os
import platform
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
CLI = HERE.parents[1] / "skills/mergeproof/scripts/cli.mjs"
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
ENV.update(
    GIT_AUTHOR_NAME="Fixture",
    GIT_AUTHOR_EMAIL="fixture@example.invalid",
    GIT_COMMITTER_NAME="Fixture",
    GIT_COMMITTER_EMAIL="fixture@example.invalid",
    GIT_COMMITTER_DATE="2001-01-01T00:00:00Z",
    GIT_AUTHOR_DATE="2001-01-01T00:00:00Z",
    GIT_CONFIG_GLOBAL=os.devnull,
    GIT_CONFIG_NOSYSTEM="1",
    GIT_ALLOW_PROTOCOL="file",
    GIT_NO_LAZY_FETCH="1",
    LC_ALL="C",
)


def git(*args):
    return (
        subprocess.check_output(
            ["git", "-c", "core.hooksPath=/dev/null", *args], cwd=cwd, env=ENV
        )
        .decode()
        .strip()
    )


def measure(tool, args, codes, **meta):
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        start = time.monotonic_ns()
        with subprocess.Popen(args, cwd=cwd, env=ENV, stdout=out, stderr=err) as child:
            _, status, use = os.wait4(child.pid, 0)
            child.returncode = os.waitstatus_to_exitcode(status)
        elapsed = (time.monotonic_ns() - start) / 1e6
        if child.returncode not in codes:
            raise RuntimeError((tool, child.returncode))
        out.seek(0)
        return dict(
            tool=tool,
            ms=round(elapsed, 2),
            peakKiB=use.ru_maxrss,
            exit=child.returncode,
            **meta,
        ), out.read()


def run_api(remove):
    base = {
        "openapi": "3.0.3",
        "info": {"title": "Checkout", "version": "1.0.0"},
        "paths": {"/pay": {"post": {"responses": {"200": {"description": "Paid"}}}}},
    }
    spec = cwd / "openapi.json"
    git("init", "-q", "--template=", "--object-format=sha1", "-b", "main")
    git("config", "--local", "maintenance.auto", "false")
    spec.write_text(json.dumps(base, indent=2) + "\n")
    git("add", ".")
    git("commit", "-qm", "base")
    git("switch", "-qc", "feature")
    if remove:
        base["paths"] = {}
    else:
        base["info"]["description"] = "Payments"
    spec.write_text(json.dumps(base, indent=2) + "\n")
    git("commit", "-qam", "incoming")
    git("switch", "-q", "main")
    (cwd / "notes.txt").write_text("review checkout")
    git("add", ".")
    git("commit", "-qm", "target")
    target = git("rev-parse", "main")
    source = git("rev-parse", "feature")
    git("merge", "--no-edit", "feature")
    tree = git("write-tree")
    with tempfile.TemporaryDirectory() as temp:
        before = Path(temp) / "before.json"
        before.write_text(git("show", target + ":openapi.json") + "\n")
        for trial in range(3):
            for phase in ["cold", "warm"]:
                meta = {
                    "source": source,
                    "target": target,
                    "tree": tree,
                    "trial": trial + 1,
                    "phase": phase,
                    "expected": remove,
                    "paths": 1,
                }
                for tool in (
                    ["MergeProof", "oasdiff"]
                    if trial != 1
                    else ["oasdiff", "MergeProof"]
                ):
                    if tool == "MergeProof":
                        item, raw = measure(
                            tool,
                            [
                                "node",
                                CLI,
                                "scan",
                                source,
                                target,
                                "--json",
                                "--cache-dir",
                                Path(temp) / str(trial),
                            ],
                            {0, 1},
                            **meta,
                        )
                        report = json.loads(raw)
                        if (
                            report["tree"] != tree
                            or not report["decision"]["coverage"]["complete"]
                        ):
                            raise ValueError("comparison scope changed")
                        item["observed"] = any(
                            f["rule"] == "route-removed" and "/pay" in f["message"]
                            for f in report["findings"]
                        )
                        item["verdict"] = report["verdict"]
                    else:
                        item, raw = measure(
                            tool,
                            [
                                "oasdiff",
                                "breaking",
                                before,
                                spec,
                                "--fail-on",
                                "ERR",
                                "-f",
                                "json",
                            ],
                            {0, 1},
                            **meta,
                        )
                        item["observed"] = any(
                            f["id"] == "api-path-removed-without-deprecation"
                            and f["operation"] == "POST"
                            and f["path"] == "/pay"
                            for f in json.loads(raw)
                        )
                    yield item


if __name__ == "__main__":
    versions = {
        k: subprocess.check_output([k, "--version"], text=True).strip()
        for k in ["node", "git", "oasdiff"]
    }
    if versions["oasdiff"] != "oasdiff version 1.45.0":
        raise ValueError("Use oasdiff 1.45.0")
    rows = []
    for remove in (False, True):
        with tempfile.TemporaryDirectory() as root:
            cwd = Path(root)
            rows.extend(run_api(remove))
    # Separately compare the changed-file rule with Git's own whitespace
    # checker. Score only the exact leftover-marker diagnostic, not whitespace.
    for case in map(json.loads, (HERE / "markers.jsonl").read_text().splitlines()):
        cwd = Path(sys.argv[1]).resolve() / case["project"].replace("/", "--")
        path, sha = case["path"], case["sha"]
        for rev, expected in [(sha, True), (case["repair"], False)]:
            if not rev:
                continue
            item, raw = measure(
                "git",
                [
                    "git",
                    "diff",
                    "--no-ext-diff",
                    "--no-textconv",
                    "--check",
                    rev + "^1",
                    rev,
                    "--",
                    path,
                ],
                {0, 2},
                sha=rev,
                path=path,
                project=case["project"],
                expected=expected,
            )
            item["observed"] = b"leftover conflict marker" in raw
            rows.append(item)
    print(
        json.dumps(
            {
                "versions": versions,
                "platform": platform.system() + " " + platform.machine(),
                "rows": rows,
            },
            indent=2,
        )
    )

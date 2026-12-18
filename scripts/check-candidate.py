"""Cross-check a trusted installed MergeProof against Git without merging the checkout."""

import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def run(root, *command, allowed=(0,)):
    process = subprocess.run(
        command, cwd=root, stdout=subprocess.PIPE, encoding="utf-8",
        env={**os.environ, "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1"},
        check=False,
    )
    if process.returncode not in allowed:
        process.check_returncode()
    return process.returncode, process.stdout.strip()


def inspect(package, source, target):
    root = Path.cwd()
    version = json.loads((package / "package.json").read_text(encoding="utf-8"))["version"]
    cli = package / "skills/mergeproof/scripts/cli.mjs"

    def pin(ref):
        return run(root, "git", "rev-parse", "--verify", "--end-of-options", ref + "^{commit}")[1]

    source, target = pin(source), pin(target)
    # merge-tree writes objects. Keep them out of the working repository.
    with tempfile.TemporaryDirectory(prefix="mp-oracle-") as folder:
        repo = run(root, "git", "rev-parse", "--show-toplevel")[1]
        run(root, "git", "clone", "--bare", "--local", "--quiet", "--", repo, folder)
        conflict, tree = run(folder, "git", "merge-tree", "--write-tree", target, source,
                             allowed=(0, 1))
    result = dict(version=version, source=source, target=target,
                  tree=None if conflict else tree, checks=[])
    codes = {"PASS": 0, "REVIEW": 0, "BLOCK": 1, "CONFLICT": 2, "INCOMPLETE": 3}
    for command, flags in (("audit", ["--deep", "--evidence"]), ("scan", [])):
        status, stdout = run(root, "node", cli, command, source, target, *flags, "--json",
                             allowed=(0, 1, 2, 3))
        # An inspection error can share exit 3 with a valid INCOMPLETE report.
        report = json.loads(stdout)
        verdict = report["verdict"]
        if (report["version"], report["source"], report["target"], status) != (
                version, source, target, codes[verdict]):
            raise ValueError(f"{command} returned inconsistent metadata or exit status")
        if bool(conflict) != (verdict == "CONFLICT") or bool(report["conflicts"]) != bool(conflict):
            raise ValueError(f"{command} disagrees with Git on conflicts")
        if not conflict and report["tree"] != tree:
            raise ValueError(f"{command} candidate tree differs from Git")
        result["checks"].append(dict(
            command=command, verdict=verdict, exit=status, findings=len(report["findings"]),
            conflicts=len(report["conflicts"]), coverage=report["decision"]["coverage"],
        ))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, help="Reviewed installed package root")
    parser.add_argument("source")
    parser.add_argument("target")
    args = parser.parse_args()
    try:
        summary = inspect(args.package.resolve(), args.source, args.target)
    except (OSError, subprocess.CalledProcessError, KeyError, TypeError, ValueError) as error:
        print(f"Candidate verification failed: {error}", file=sys.stderr)
        raise SystemExit(4) from error
    print(json.dumps(summary, indent=2))
    # Preserve conflicts and blocking evidence even if the other scope is incomplete.
    exits = {check["exit"] for check in summary["checks"]}
    raise SystemExit(next(code for code in (2, 1, 3, 0) if code in exits))

"""Check pinned public deployment inputs offline without checking out or executing apps."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent


def git(root, *args):
    return subprocess.check_output(
        ["git", *args], cwd=root, text=True,
        env={**os.environ, "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1"},
    )


def require(ok, message):
    if not ok:
        raise ValueError(message)


def verify(label, pin, root, seen):
    project, rev = pin
    require(project == label["project"], "Unexpected project")
    require(git(root, "rev-parse", "--is-shallow-repository").strip() == "false",
            "Use a complete history for the overlap check")
    commits = set(git(root, "rev-list", rev).splitlines())
    require(rev in commits and not commits.intersection(seen), "History missing or overlaps")
    seen.update(commits)

    def lines(path):
        return git(root, "cat-file", "blob", rev + ":" + path).splitlines()

    def check(number, text):
        require(compose[number - 1] == text, f"{project} deployment line {number}")

    variable = label["variable"]
    bindings = label["environment"]
    address = bindings[variable]
    if project == "open-telemetry/opentelemetry-demo":
        compose = lines("compose.yaml")
        env = lines(".env")
        check(259, "  " + label["caller"] + ":")
        check(281, "      - " + variable)
        for name, value in bindings.items():
            require(env.count(f"{name}={value}") == 1, f"Unverified {name}")
        for (name, port), (service, target, key) in zip(
            label["providers"], [(531, 545, "PRODUCT_CATALOG_PORT"), (182, 198, "CURRENCY_PORT")],
            strict=True,
        ):
            check(service, "  " + name + ":")
            check(target, '      - "${' + key + '}"')
            require(env.count(f"{key}={port}") == 1, f"Unverified {key}")
        address = address.replace("${PRODUCT_CATALOG_PORT}", bindings["PRODUCT_CATALOG_PORT"])
    elif project == "aws-containers/retail-store-sample-app":
        compose = lines("src/catalog/docker-compose.yml")
        check(2, "  " + label["caller"] + ":")
        check(25, "      - " + variable + "=" + address)
        check(24, "      - RETAIL_CATALOG_SEARCH_ENABLED=${SEARCH_ENABLED:-false}")
        (db, db_port), (search, search_port) = label["providers"]
        check(23, f"      - RETAIL_CATALOG_PERSISTENCE_ENDPOINT={db}:{db_port}")
        check(41, "  " + db + ":")
        check(72, "  " + search + ":")
        check(82, f'      - "{search_port}:{search_port}"')
        address = address.removeprefix("http://")
    else:
        raise ValueError("Unexpected projection")
    matches = [name for name, port in label["providers"] if f"{name}:{port}" == address]
    require(matches == [label["destination"]], "Wrong operation label")
    print(project, len(commits), "commits, verified", label["destination"])


if __name__ == "__main__":
    pins = re.findall(r"^- ([\w.-]+/[\w.-]+) ([0-9a-f]{40})$", (HERE / "PLAN.md").read_text(), re.M)
    labels = json.loads((HERE / "labels.json").read_text())
    previous = set(git(HERE.parents[2], "grep", "-hoE", "[0-9a-f]{40}", "dbfc175", "--", "benchmark").splitlines())
    print(len(previous), "previous benchmark identifiers")
    require(len(pins) == 2, "Expected two pinned projects")
    for row, pin, repo in zip(labels, pins, sys.argv[1:], strict=True):
        verify(row, pin, Path(repo), previous)

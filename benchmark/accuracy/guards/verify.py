"""Validate pinned numeric and JSON equality labels from local Git objects."""
import argparse
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "reserve"))
from collect import inventory, lines, number, require

PRIOR = "0e039fff528490a9cec0f61fc2d2a04d1cd08f15"
PINS = json.loads((HERE / "pins.json").read_text())


def verify(cache):
    repos = inventory(cache, prior=PRIOR, pins=PINS, count=3, previous_ids=63220)
    data = json.loads((HERE / "labels.json").read_text())
    require(len(data["guards"]) == 8 and len(data["identities"]) == 6, "Expected 14 examples")
    for project, location, n, cap, op, reject in data["guards"]:
        if project == "fabian-hiller/valibot":
            path, span = location.split("#")
            start, end = map(int, re.fullmatch(r"L(\d+)-L(\d+)", span).groups())
            case = lines(repos[project], PINS[project], path, start, end)
            assertion = "expectActionIssue(" if reject else "expectNoActionIssue("
            require(assertion in case and op == ">", location)
            require(number(r"maxValue\((\d+)", case) == cap, location)
            values, = re.findall(r"\[([^\]]+)\]", case)
            require(str(n) in values.split(", "), location)
        else:
            require(project == "ianstormtaylor/superstruct", project)
            case = lines(repos[project], PINS[project], location, 1, 7)
            require(number(r"max\(number\(\), (\d+)", case) == cap, location)
            require(number(r"export const data = (-?\d+)", case) == n, location)
            require(op == (">=" if "exclusive: true" in case else ">"), location)
            assertion = "export const failures = [" if reject else f"export const output = {n}"
            require(case.endswith(assertion), location)

    project = "epoberezkin/fast-deep-equal"
    for start, left, right, equal in data["identities"]:
        case = lines(repos[project], PINS[project], "spec/tests.js", start, start + 2)
        # These specific test literals contain only simple keys and string
        # values. Parse JSON after quoting keys, never evaluate JavaScript.
        obj = re.sub(r"(\w+):", r'"\1":', case.replace("'", '"'))
        row = json.loads("{" + obj + "}")
        require(row == dict(value1=left, value2=right, equal=equal), f"spec/tests.js:{start}")
    print("All 14 pinned examples matched")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    verify(parser.parse_args().cache.resolve())

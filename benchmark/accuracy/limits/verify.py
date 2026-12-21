"""Read pinned assertions and implementation evidence as data from local Git."""
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "reserve"))
from collect import inventory, lines, require


def load(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))


pins = load("pins.json")
repos = inventory(Path(sys.argv[1]), prior="3c0852c01c25903da96a2c0ecb3b7942b4f885af",
                  pins=pins, count=3, previous_ids=63274)
name = "sindresorhus/round-to"
rounding = load("rounding.json")
require(len(rounding) == 15, "Rounding inventory")
for line, op, n, digits, expected in rounding:
    text = lines(repos[name], pins[name], "test.js", line, line)
    match = re.fullmatch(r"\s*assert.equal\(roundTo(Up|Down)?\(([.\d]+), (\d+)\), ([.\d]+)\);", text)
    require(match and {None: "round", "Up": "ceil", "Down": "floor"}[match[1]] == op and
            [float(match[2]), int(match[3]), float(match[4])] == [n, digits, expected], text)
units = load("units.json")
require(len(units) == 8, "Unit inventory")
for project, path, start, end, left, right, compatible in units:
    text = lines(repos[project], pins[project], path, start, end)
    if project.startswith("convert-units/"):
        require(not compatible and f".from('{left}').to('{right}')" in text
                and ".toThrow()" in text, text)
    elif compatible:
        require(f'Qty("2.5{left}")' in text and f'Qty("3{right}")' in text
                and "qty1.add(qty2)" in text and ".toBe(" in text.splitlines()[-1], text)
    else:
        require(f"Incompatible units: {left} and {right}" in text.splitlines()[-1], text)
print("Verified", len(rounding), "numeric and", len(units), "unit assertions")

# Print the exact ranges for manual review. This cannot prove that a
# translation has preserved the full contract of a library.
cache = Path(sys.argv[2])
review = load("../review/pins.json")
ops = load("implementations.json")
require(ops.keys() == review.keys(), "Implementation inventory")
for project, (path, start, end, operation) in ops.items():
    repo = cache / project.replace("/", "--")
    print(project, operation, path, start, end)
    print(lines(repo, review[project], path, start, end))
    if operation == "range":
        print(lines(repo, review[project], path, 172, 190))

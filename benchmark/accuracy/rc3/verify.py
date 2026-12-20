"""Check reserved histories and frozen assertions using Git objects only."""
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "reserve"))
from collect import inventory, lines, require

pins = json.loads((HERE / "pins.json").read_text())
labels = json.loads((HERE / "labels.json").read_text())
repos = inventory(Path(sys.argv[1]), prior="85a9f824dd213956ad034f9004c5a767b0192b3d",
                  pins=pins, count=2, previous_ids=63240)
for kind, project in [("clamp", "stdlib-js/math-base-special-clamp"),
                      ("range", "sindresorhus/in-range")]:
    require(len(labels[kind]) == 6, kind)
    for line, value, low, high, expected in labels[kind]:
        if kind == "clamp":
            text = lines(repos[project], pins[project], "test/test.js", line, line + 1)
            match = re.search(r"v = clamp\( ([-.\d]+), ([-.\d]+), ([-.\d]+) \);\s+"
                              r"t.strictEqual\( v, ([-.\d]+),", text)
            require(match and list(map(float, match.groups())) == [value, low, high, expected], text)
        else:
            text = lines(repos[project], pins[project], "test.js", line, line)
            match = re.search(r"t\.(true|false)\(inRange\(([-.\d]+), "
                              r"\{start: ([-.\d]+), end: ([-.\d]+)\}\)\);", text)
            require(match and list(map(float, match.groups()[1:])) == [value, low, high]
                    and (match[1] == "true") is expected, text)
    print(kind, "verified", len(labels[kind]))

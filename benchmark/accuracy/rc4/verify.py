"""Read pinned service routes from Git data only."""
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "reserve"))
from collect import inventory, lines, require

pins = json.loads((HERE / "pins.json").read_text())
repos = inventory(Path(sys.argv[1]), prior="563a5c1bd59618607e0b82aeedbf5fcf6b9df5b0",
                  pins=pins, count=2, previous_ids=63332)
labels = json.loads((HERE / "labels.json").read_text())
require([row["project"] for row in labels] == list(pins), "Missing route")
for row in labels:
    p = row["project"]

    def read(name, line):
        path = "kubernetes-manifests/" + name + ".yaml"
        return lines(repos[p], pins[p], path, line, line).strip()

    caller, kind, name = row["caller"]
    require(read(caller, kind) == "kind: Deployment", caller)
    require(read(caller, name) == "name: " + caller, caller)
    key, addr, line = row["address"]
    require(read(caller, line) == "- name: " + key, key)
    require(read(caller, line + 1) in ("value: " + addr, 'value: "' + addr + '"'), addr)
    addresses = set()
    for service, port, kind, name, number in row["providers"]:
        require(read(service, kind) == "kind: Service", service)
        require(read(service, name) == "name: " + service, service)
        require(read(service, number) == "port: " + str(port), service)
        addresses.add(f"{service}:{port}")
    require(addr in addresses and len(addresses) == 2, p)
    print(p, caller, key, addr, "verified")

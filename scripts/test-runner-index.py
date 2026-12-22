"""Run with a private copy of the RC.7 indexes, key and five database files."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
verification = here.parent / "docs/verification"
report = verification / "rc.4/runner-advisories.json"
expected = verification / "rc.7/runner-index.json"
original = Path(sys.argv[1])


def run(directory, code):
    result = subprocess.run([sys.executable, "-IB", here / "check-runner-index.py",
                             report, directory], capture_output=True)
    if result.returncode != code or (code == 0 and result.stdout != expected.read_bytes()):
        raise RuntimeError((result.returncode, result.stderr))
    if code and result.stdout:
        raise RuntimeError("Invalid data produced output")


run(original, 0)
with tempfile.TemporaryDirectory() as tmp:
    folder = Path(tmp)
    files = ["main.tgz", "community.tgz", "key.pub"]
    files.extend(item["image"] + ".db" for item in json.loads(expected.read_bytes())["evidence"])
    for name in files:
        (folder / name).write_bytes((original / name).read_bytes())
    for name in files:
        raw = (original / name).read_bytes()
        (folder / name).write_bytes(raw[:-1] + bytes([raw[-1] ^ 1]))
        run(folder, 2)
        (folder / name).write_bytes(raw)
    (folder / "key.pub").unlink()
    run(folder, 2)
print("Matched reference and rejected eight modified inputs and a missing key")

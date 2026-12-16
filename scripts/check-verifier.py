"""Negative controls for the release verifier. Run from a clean repository root."""
from copy import copy
from io import BytesIO
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile


def check(path, expected=None):
    run = subprocess.run(
        [sys.executable, "scripts/verify-package.py", path, "HEAD", "--release"],
        capture_output=True, text=True,
    )
    if expected is None:
        run.check_returncode()
    elif run.returncode == 0 or "ValueError: " + expected not in run.stderr:
        raise AssertionError((expected, run.returncode, run.stderr))


def main(source):
    check(source)
    with tarfile.open(source, "r:gz") as archive:
        rows = [(entry, archive.extractfile(entry).read()) for entry in archive]
    first, data = rows[0]
    unexpected = "Unexpected or duplicate entry"
    cases = {
        "omission": "Missing entries",
        "addition": unexpected,
        "duplicate": unexpected,
        "case": unexpected,
        "traversal": unexpected,
        "symlink": unexpected,
        "content": "Changed content",
        "permissions": "Unexpected permissions",
    }
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "control.tgz"
        for case, expected in cases.items():
            entry = copy(first)
            payload = data
            rest = rows[1:]
            if case in ("addition", "duplicate", "case"):
                rest = rows
            if case == "addition":
                entry.name = "package/unlisted"
            elif case == "case":
                entry.name = entry.name.upper()
            elif case == "traversal":
                entry.name = "package/../outside"
            elif case == "symlink":
                entry.type = tarfile.SYMTYPE
                entry.linkname = "package/package.json"
                entry.size = 0
            elif case == "content":
                payload = bytes([data[0] ^ 1]) + data[1:]
            elif case == "permissions":
                entry.mode &= 0o700
            with tarfile.open(path, "w:gz") as out:
                if case != "omission":
                    out.addfile(entry, BytesIO(payload))
                for member, contents in rest:
                    out.addfile(member, BytesIO(contents))
            check(path, expected)
            print("Rejected", case)


if __name__ == "__main__":
    main(sys.argv[1])

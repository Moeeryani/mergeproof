"""Build an offline install kit from two reviewed npm tarballs."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZipInfo

KIT = Path(__file__).resolve().parent
ROOT = KIT.parents[1]
# Limit the payload to the install check and its local fixtures and references.
SUPPORT = (
    "LICENSE", "package.json", "scripts/check-native.mjs", "scripts/check-install.mjs",
    "benchmark/fixtures.mjs", "integrations/vscode/extension.cjs",
    "skills/mergeproof/scripts/cleanup.mjs", "docs/handbook.md", "docs/handbook.ar.md",
    "docs/beta.md", "examples/playground/index.html", "integrations/runners/javascript.Dockerfile",
    "integrations/runners/javascript/package.json", "integrations/runners/javascript/npm-shrinkwrap.json",
    "integrations/runners/python.Dockerfile", "integrations/runners/python-requirements.txt",
    "integrations/runners/php.Dockerfile",
)


def build(candidate, previous, output, release=2):
    profile = KIT / f"rc{release}" if release != 2 else KIT
    folder = f"mergeproof-rc{release}"
    pins = json.loads((profile / "pins.json").read_text())
    files = {}
    for key, path in (("candidate", candidate), ("previous", previous)):
        pin = pins[key]
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != pin["sha256"]:
            raise SystemExit(f"Wrong {key} digest")
        subprocess.run([sys.executable, "scripts/verify-package.py", path.resolve(),
                        pin["commit"], "--release"], cwd=ROOT, check=True)
        files[key + ".tgz"] = data
    for name in SUPPORT:
        files[name] = subprocess.check_output(
            ["git", "show", pins["candidate"]["commit"] + ":" + name], cwd=ROOT)
    for name in ("README.md", "verify.mjs", "pins.json", "verify-macos.sh", "verify-windows.ps1"):
        source = profile if name in ("README.md", "pins.json") else KIT
        files[name] = (source / name).read_bytes()
    # Fixed timestamps and stored entries keep bytes stable across zlib versions.
    with ZipFile(output, "x") as archive:
        for name, data in sorted(files.items()):
            entry = ZipInfo(folder + "/" + name)
            entry.create_system = 3
            entry.external_attr = (0o100755 if name.endswith(".sh") else 0o100644) << 16
            archive.writestr(entry, data)
    print(hashlib.sha256(output.read_bytes()).hexdigest(), output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    versions = parser.add_mutually_exclusive_group()
    for rc in (3, 4, 5, 6, 7):
        versions.add_argument(f"--rc{rc}", dest="release", action="store_const",
                              const=rc, default=2, help=f"Use RC.{rc} and RC.{rc - 1}")
    for arg in ("candidate", "previous", "output"):
        parser.add_argument(arg, type=Path)
    build(**vars(parser.parse_args()))

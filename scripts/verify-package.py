"""Verify an npm pack archive against committed Git blobs without running it."""
import base64
import hashlib
from pathlib import Path
import subprocess
import sys
import tarfile


def git(*args):
    return subprocess.check_output(["git", *args])


def verify(archive, ref):
    paths = ["package.json", "LICENSE", "README.md", "README.ar.md",
             "skills/mergeproof", "integrations/runners",
             *["docs/" + name + ".md" for name in
               ("contracts", "discovery", "runtime", "guide", "extensions")]]
    tree = git("rev-parse", "--verify", "--end-of-options", ref + "^{tree}").strip().decode()
    # Include these exact files when checking beta.3 and later source trees.
    # Keep earlier tarballs verifiable against their own pinned commits.
    for name in ("docs/handbook.md", "docs/handbook.ar.md", "docs/beta.md",
                 "examples/playground/index.html"):
        if git("ls-tree", "-z", tree, "--", name):
            paths.append(name)
    files = {}
    for line in git("ls-tree", "-rz", tree, "--", *paths).split(b"\0"):
        if not line:
            continue
        meta, path = line.decode().split("\t", 1)
        mode, kind, oid = meta.split()
        if kind != "blob" or mode not in ("100644", "100755"):
            raise ValueError(path)
        files["package/" + path] = (oid, int(mode, 8) & 0o777)
    if "package/package.json" not in files:
        raise ValueError("Run from repository root")
    seen = set()
    with tarfile.open(archive, "r:gz") as package:
        for entry in package:
            name = entry.name
            if not entry.isfile() or name not in files or name.casefold() in seen:
                raise ValueError(f"Unexpected or duplicate entry {name}")
            seen.add(name.casefold())
            oid, mode = files.pop(name)
            if "--release" in sys.argv[3:] and entry.mode != mode:
                raise ValueError(f"Unexpected permissions on {name}")
            data = git("cat-file", "blob", oid)
            if entry.size != len(data) or package.extractfile(entry).read() != data:
                raise ValueError(f"Changed content in {name}")
    if files:
        raise ValueError(f"Missing entries {sorted(files)}")
    digest = hashlib.sha512(Path(archive).read_bytes()).digest()
    print(len(seen), "files verified", "sha512-" + base64.b64encode(digest).decode())


if __name__ == "__main__":
    verify(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "HEAD")

"""Restore npm's missing Unix CLI bit on Windows after verifying all Git blobs."""
import gzip
from io import BytesIO
from pathlib import Path
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory


def restore(source, destination, ref):
    def verify(path, *flags):
        subprocess.run([sys.executable, "scripts/verify-package.py", path, ref, *flags],
                       check=True)

    tree = subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", ref + "^{tree}"],
        text=True,
    ).strip()
    ref = tree
    verify(source)
    data = BytesIO()
    with tarfile.open(source, "r:gz") as archive, gzip.GzipFile(
        fileobj=data, mode="wb", mtime=0
    ) as stream, tarfile.open(fileobj=stream, mode="w|") as out:
        for entry in archive:
            if entry.name == "package/skills/mergeproof/scripts/cli.mjs" and entry.mode == 0o644:
                entry.mode = 0o755
            out.addfile(entry, archive.extractfile(entry))
    with TemporaryDirectory() as scratch:
        candidate = Path(scratch) / "verified.tgz"
        candidate.write_bytes(data.getvalue())
        verify(candidate, "--release")
    with Path(destination).open("xb") as target:
        target.write(data.getvalue())


if __name__ == "__main__":
    restore(*sys.argv[1:])

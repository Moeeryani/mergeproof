"""Reconcile the five RC.7 Alpine inventory reports with signed v3.25 x86_64 indexes offline."""
from collections import defaultdict
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
PIN = ROOT / "docs/verification/rc.4/runner-advisories.json"
INVENTORY = ROOT / "docs/verification/rc.7/runner-index.json"
KEY = "207e4696d3c05f7cb05966aee557307151f1f00217af4143c1bcaf33b8df733f"
SIGNATURE = ".SIGN.RSA.alpine-devel@lists.alpinelinux.org-6165ee59.rsa.pub"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def records(raw):
    for block in raw.decode().strip().split("\n\n"):
        row = {}
        for line in block.splitlines():
            if len(line) >= 2 and line[1] == ":" and line[0] in "CPVoAISTD":
                require(line[0] not in row, "Duplicate APK field")
                row[line[0]] = line[2:]
        require(all(row.get(k) for k in "CPVA"), "Incomplete APK record")
        row.setdefault("o", row["P"])
        yield row


def signed_index(raw, key):
    # Alpine v2 APKINDEX has a gzip member with a detached RSA signature
    # followed by the exact compressed bytes it signs. Extract nothing to disk.
    first = zlib.decompressobj(31)
    data = first.decompress(raw, 16384)
    require(first.eof and first.unused_data, "Invalid signed index")
    payload = first.unused_data
    with tarfile.open(fileobj=BytesIO(data), mode="r:") as signatures:
        require(signatures.getnames() == [SIGNATURE], "Unexpected Alpine signer")
        signature = signatures.extractfile(SIGNATURE).read()
    with tempfile.TemporaryDirectory() as temp:
        pub, sig = Path(temp, "key.pub"), Path(temp, "index.sig")
        pub.write_bytes(key)
        sig.write_bytes(signature)
        subprocess.run(["openssl", "dgst", "-sha1", "-verify", str(pub),
                        "-signature", str(sig)], input=payload, check=True,
                       stdout=subprocess.DEVNULL, timeout=20)
    with tarfile.open(fileobj=BytesIO(payload), mode="r:gz") as archive:
        require(archive.getnames() == ["DESCRIPTION", "APKINDEX"], "Invalid index members")
        description = archive.extractfile("DESCRIPTION").read().decode().strip()
        require(description.startswith("v3.25."), "Wrong Alpine branch")
        return description, list(records(archive.extractfile("APKINDEX").read()))


def reconcile(report, directory):
    data = json.loads(report.read_bytes())
    pinned = json.loads(PIN.read_bytes())
    require(data == pinned, "This profile requires the reviewed RC.7 SecDB and image results")
    key = (directory / "key.pub").read_bytes()
    require(sha256(key).hexdigest() == KEY, "Unrecognized Alpine key")
    indexes, packages = {}, set()
    for repo in ("main", "community"):
        raw = (directory / (repo + ".tgz")).read_bytes()
        description, rows = signed_index(raw, key)
        indexes[repo] = dict(description=description, sha256=sha256(raw).hexdigest())
        for row in rows:
            require(row["A"] in ("x86_64", "noarch"), "Wrong architecture")
            packages.add(tuple(row[k] for k in "PVoAC"))

    pinned_db = {r["image"]: r["database"] for r in json.loads(INVENTORY.read_bytes())["evidence"]}
    groups = defaultdict(list)
    checks = []
    for image in data["images"]:
        name = image["image"].removeprefix("sha256:")
        raw = (directory / (name + ".db")).read_bytes()
        require(sha256(raw).hexdigest() == pinned_db.get(name), "Inventory digest mismatch")
        rows = list(records(raw))
        unknown = {(item["origin"], item["version"]) for item in image["unmatched"]}
        origins = {(r["o"], r["V"]) for r in rows}
        require(len(rows) == image["packages"] and len(origins) == image["origins"]
                and unknown <= origins, "Wrong inventory for " + name)
        matched = virtual = 0
        for row in rows:
            pair = row["o"], row["V"]
            if pair not in unknown:
                continue
            if row["P"] == ".python-rundeps":
                require(row["o"] == row["P"] and row["T"] == "virtual meta package"
                        and row["I"] == row["S"] == "0" and row.get("D"), "Unexpected virtual package")
                virtual += 1
                status = "virtual"
            else:
                matched += 1
                status = "signed-index" if tuple(row[k] for k in "PVoAC") in packages else "unconfirmed"
            groups[(*pair, status, row["P"])].append(name)
        checks.append(dict(image=name, database=sha256(raw).hexdigest(),
                           unmatchedOrigins=len(unknown), binaries=matched, virtual=virtual))
    return dict(indexes=indexes, evidence=checks, packages=[
        dict(origin=origin, version=version, status=status, package=package, occurrences=len(names))
        for (origin, version, status, package), names in sorted(groups.items())
    ])


if __name__ == "__main__":
    try:
        report, directory = map(Path, sys.argv[1:])
        result = reconcile(report, directory)
        print(json.dumps(result, indent=2))
        sys.exit(int(any(row["status"] == "unconfirmed" for row in result["packages"])))
    except (OSError, ValueError, KeyError, TypeError, tarfile.TarError, zlib.error,
            subprocess.SubprocessError) as error:
        print("Invalid inventory or index: " + str(error), file=sys.stderr)
        sys.exit(2)

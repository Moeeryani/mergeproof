"""Independent Git and stdlib oracles. Stdout is a private pipe, not a report."""

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEXT = {
    "js",
    "cjs",
    "mjs",
    "jsx",
    "ts",
    "mts",
    "cts",
    "tsx",
    "json",
    "yaml",
    "yml",
    "go",
    "rs",
    "py",
    "rb",
    "php",
    "java",
    "sql",
    "css",
    "html",
    "cs",
    "cpp",
    "c",
    "h",
    "kt",
    "swift",
    "vue",
    "svelte",
}
FIELDS = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
    "version",
    "name",
]
MANIFEST = ["engines", "exports", "main", "type", "peerDependencies"]
TOKEN = re.compile(rb"^(<{7,}|>{7,}|={7,})(?:[ \t].*)?$")
ENV = {
    **{k: v for k, v in os.environ.items() if not k.startswith("GIT_")},
    "GIT_NO_LAZY_FETCH": "1",
    "GIT_NO_REPLACE_OBJECTS": "1",
    "GIT_ALLOW_PROTOCOL": "file",
}


def git(*args):
    return subprocess.check_output(["git", "-C", repo, *args], env=ENV)


def first_marker(data):
    if b"<<<<<<<" not in data:
        return None
    stack = []
    for line, raw in enumerate(data.removeprefix(b"\xef\xbb\xbf").split(b"\n"), 1):
        m = TOKEN.fullmatch(raw.removesuffix(b"\r"))
        if not m:
            continue
        token = m[1]
        if token[0] == 60:
            stack = [line, len(token)]
        elif stack and len(token) == stack[1]:
            if token[0] == 61 and not raw.strip().strip(b"="):
                stack.append(line)
            elif token[0] == 62:
                if len(stack) >= 3:
                    return stack[0]
                stack.clear()
    return None


def strict(raw):
    def unique(pairs):
        obj = dict(pairs)
        if len(obj) != len(pairs):
            raise ValueError("duplicate")
        return obj

    try:
        obj = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique)
        if type(obj) is dict:
            return obj
    except (ValueError, RecursionError):
        pass
    return None


def canonical(x, ordered=False):
    return json.dumps(x, sort_keys=not ordered, separators=(",", ":"))


def send(**row):
    print(json.dumps(row, separators=(",", ":")))


def blob(oid):
    batch.stdin.write(oid.encode() + b"\n")
    batch.stdin.flush()
    header = batch.stdout.readline().split()
    if len(header) == 2 and header[1] == b"missing":
        if ":" not in oid:
            raise ValueError("missing pinned object")
        return None
    _, kind, size = header
    size = int(size)
    if size > 2_000_000 or kind != b"blob":
        while size:
            chunk = batch.stdout.read(min(size, 65536))
            if not chunk:
                raise EOFError()
            size -= len(chunk)
        data = None
    else:
        data = batch.stdout.read(size)
    if batch.stdout.read(1) != b"\n":
        raise EOFError()
    return data


def comparison(sha, target, source):
    diff = git(
        "diff-tree",
        "-r",
        "--no-commit-id",
        "--no-renames",
        "--raw",
        "--no-abbrev",
        "-z",
        target,
        sha,
    ).split(b"\0")[:-1]
    files, markers, fields = [], [], None
    skipped = used = 0
    pair = []
    for meta, path in zip(diff[::2], diff[1::2], strict=True):
        _, mode, old, new, status = meta.decode().split()
        if (
            not mode.startswith("100")
            or path.split(b".")[-1].lower().decode("ascii", "ignore") not in TEXT
        ):
            continue
        if len(files) >= 300 or used >= 4_000_000:
            skipped += 1
            continue
        raw = blob(new)
        if raw is None or b"\0" in raw:
            skipped += 1
            continue
        used += len(raw)
        languages[path.split(b".")[-1].lower().decode("ascii", "ignore")] += 1
        # SHA-256 of the path identifies findings without releasing paths or source text.
        key = hashlib.sha256(path).hexdigest()
        files.append([key, raw.decode("utf-8", "replace")])
        line = first_marker(raw)
        if line:
            markers.append([key, line])
        if path == b"package.json" and status == "M":
            before = blob(old)
            a, b = strict(before or b""), strict(raw)
            if a is not None and b is not None:
                pair = [before.decode("utf-8-sig"), raw.decode("utf-8-sig")]
                fields = [
                    k
                    for k in MANIFEST
                    if (k in a) != (k in b)
                    or canonical(a.get(k), k == "exports")
                    != canonical(b.get(k), k == "exports")
                ]
    send(
        kind="merge",
        sha=sha,
        target=target,
        source=source,
        changed=len(diff) // 2,
        skipped=skipped,
        files=files,
        markers=markers,
        pair=pair,
        fields=fields,
    )


def snapshot(sha):
    raw = [blob(sha + ":" + name) for name in ("package.json", "package-lock.json")]
    a, b = [strict(x or b"") for x in raw]
    if a is None or b is None or type(b.get("packages")) is not dict:
        return None
    root = b["packages"].get("")
    if type(root) is not dict:
        return None
    # Project only the two root records. Preserve raw field ordering and values.
    fields = {
        k: (canonical(a[k]), canonical(root[k]))
        for k in FIELDS
        if k in a
        and k in root
        and isinstance(a[k], (str, dict))
        and isinstance(root[k], (str, dict))
    }
    return (sha, fields, [json.dumps(a), json.dumps({"packages": {"": root}})])


def mirrors(tip):
    revs = (
        git(
            "log",
            "--first-parent",
            "--format=%H",
            "-160",
            tip,
            "--",
            "package.json",
            "package-lock.json",
        )
        .decode()
        .splitlines()
    )
    rows = [snapshot(x) for x in reversed(revs)]
    safe = failed = unpaired = 0
    for i in range(1, len(rows)):
        prev, now = rows[i - 1 : i + 1]
        if not prev or not now:
            continue
        eligible = [
            k
            for k in FIELDS
            if k in prev[1]
            and k in now[1]
            and prev[1][k][0] == prev[1][k][1]
            and prev[1][k] != now[1][k]
        ]
        changed = [k for k in eligible if now[1][k][0] != now[1][k][1]]
        if not eligible or not changed and safe >= 8:
            continue
        key = (changed or eligible)[0]
        fix = None
        if changed:
            for later in rows[i + 1 : i + 6]:
                if not later or key not in later[1]:
                    break
                if later[1][key][0] == later[1][key][1]:
                    fix = later
                    break
            if not fix:
                unpaired += 1
                continue
            failed += 1
        else:
            safe += 1
        send(
            kind="mirror",
            sha=now[0],
            baseline=prev[0],
            field=key,
            fix=fix and fix[0],
            pair=[prev[2], now[2]],
            repair=fix and fix[2],
        )
    return {
        "inspected": len(rows),
        "unavailable": rows.count(None),
        "repairs": failed,
        "negatives": safe,
        "unpaired": unpaired,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument(
        "--fetch", action="store_true", help="clone missing pins over HTTPS"
    )
    args = parser.parse_args()
    pins = json.loads((HERE / "pins.json").read_text())
    seen = set()
    for n, pin in enumerate(pins):
        project, tip = pin["project"], pin["tip"]
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", project) or not re.fullmatch(
            "[a-f0-9]{40}", tip
        ):
            raise ValueError("bad pin")
        repo = args.cache.resolve() / project.replace("/", "--")
        if args.fetch and not repo.exists():
            subprocess.run(
                [
                    "git",
                    "clone",
                    "--bare",
                    "--no-tags",
                    "--single-branch",
                    "https://github.com/" + project + ".git",
                    repo,
                ],
                check=True,
            )
        if git("rev-parse", "--is-shallow-repository").strip() != b"false":
            raise ValueError("full history required")
        languages = Counter()
        send(kind="project", **pin)
        merges = (
            git(
                "rev-list",
                "--topo-order",
                "--max-parents=2",
                "--min-parents=2",
                "--parents",
                "-80",
                tip,
            )
            .decode()
            .splitlines()
        )
        with subprocess.Popen(
            ["git", "-C", repo, "cat-file", "--batch"],
            env=ENV,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
        ) as batch:
            count = 0
            for row in merges:
                sha, target, source = row.split()
                if sha in seen:
                    continue
                seen.add(sha)
                comparison(sha, target, source)
                count += 1
            totals = mirrors(tip)
            batch.stdin.close()
            if batch.wait():
                raise RuntimeError("Git batch failed")
        send(
            kind="end",
            merges=count,
            duplicates=len(merges) - count,
            extensions=languages,
            **totals,
        )
        if n % 20 == 0:
            print(n, project, len(seen), file=sys.stderr)
    send(kind="complete", projects=len(pins), merges=len(seen))

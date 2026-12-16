"""Compare static call decisions to Python inspect on real API shapes. No project imports."""

import ast
import inspect
import json
from pathlib import Path
import subprocess
import sys

root = Path(sys.argv[1]).resolve()
here = Path(__file__).resolve().parent
scripts = here.parents[1] / "skills/mergeproof/scripts"
P = inspect.Parameter


def reference(fn):
    args = fn.args
    params = []
    positional = args.posonlyargs + args.args
    required = len(positional) - len(args.defaults)
    for i, arg in enumerate(positional):
        kind = (
            P.POSITIONAL_ONLY if i < len(args.posonlyargs) else P.POSITIONAL_OR_KEYWORD
        )
        params.append(P(arg.arg, kind, default=P.empty if i < required else None))
    if args.vararg:
        params.append(P(args.vararg.arg, P.VAR_POSITIONAL))
    for arg, d in zip(args.kwonlyargs, args.kw_defaults):
        params.append(
            P(arg.arg, P.KEYWORD_ONLY, default=P.empty if d is None else None)
        )
    if args.kwarg:
        params.append(P(args.kwarg.arg, P.VAR_KEYWORD))
    return inspect.Signature(params)


def examples(sig):
    args = list(sig.parameters.values())
    pos = [
        p.name for p in args if p.kind in (P.POSITIONAL_ONLY, P.POSITIONAL_OR_KEYWORD)
    ]
    kw = [p.name for p in args if p.kind == P.KEYWORD_ONLY and p.default == P.empty]
    only = [p.name for p in args if p.kind == P.POSITIONAL_ONLY]
    named = [p.name for p in args if p.kind == P.POSITIONAL_OR_KEYWORD]
    shapes = [
        (0, []),
        (len(pos), kw),
        (len(pos) + 1, kw),
        (len(only), named + kw),
        (len(pos), kw + ["unknown_argument"]),
        (len(pos), kw + named[:1]),
        (len(pos), []),
    ]
    seen = set()
    for count, names in shapes:
        names = sorted(set(names))
        key = count, tuple(names)
        if key in seen:
            continue
        seen.add(key)
        try:
            sig.bind(*([None] * count), **dict.fromkeys(names))
            ok = True
        except TypeError:
            ok = False
        yield [dict(argc=count, keywords=names), ok]


results = []
for pin in json.loads((here.parent / "bench/merges.json").read_text()):
    project = pin["project"]
    if not project.startswith(("django/", "encode/", "pallets/", "pytest-dev/")):
        continue
    repo = root / project.replace("/", "--")

    def git(*args):
        return subprocess.check_output(["git", "-C", repo, *args])

    paths = git("ls-tree", "-r", "--name-only", pin["tip"]).decode().splitlines()
    paths = [
        p
        for p in paths
        if p.endswith(".py")
        and p.startswith(
            (
                "src/",
                "django/",
                "httpx/",
                "starlette/",
                "rest_framework/",
                "uvicorn/",
                "httpcore/",
            )
        )
        and "/migrations/" not in p
    ][:150]
    if not paths:
        continue
    sources = [git("show", pin["tip"] + ":" + p).decode() for p in paths]
    models = json.loads(
        subprocess.check_output(
            [sys.executable, "-I", "-S", scripts / "python_ast.py"],
            input=json.dumps(sources).encode(),
        )
    )
    checks = []
    skipped = 0
    for source, model in zip(sources, models, strict=True):
        if model is None:
            skipped += 1
            continue
        functions = {
            fn.name: fn
            for fn in ast.parse(source).body
            if isinstance(fn, (ast.FunctionDef, ast.AsyncFunctionDef))
        }
        for name, fn in functions.items():
            if fn.decorator_list:
                continue
            checks.append([model["defs"][name], list(examples(reference(fn)))])
    code = """import {mismatch} from './binding.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
for(const [def,examples] of JSON.parse(fs.readFileSync(0)))for(const [call,valid] of examples)assert.equal(mismatch(def,call)===null,valid,JSON.stringify([def,call]))"""
    subprocess.run(
        ["node", "--input-type=module", "-e", code],
        cwd=scripts,
        input=json.dumps(checks).encode(),
        check=True,
    )
    results.append(
        dict(
            project=project,
            tip=pin["tip"],
            files=len(paths),
            skipped=skipped,
            functions=len(checks),
            checks=sum(len(c) for _, c in checks),
        )
    )
print(json.dumps(results, indent=2))

"""Read source strings from stdin. Never import or execute analyzed files."""

import ast
import json
import sys

SCOPES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda, ast.ClassDef)


def local_nodes(scope):
    """Walk one lexical scope without inheriting nested arguments or returns."""
    stack = list(reversed(list(ast.iter_child_nodes(scope))))
    while stack:
        node = stack.pop()
        yield node
        if not isinstance(node, SCOPES):
            stack.extend(reversed(list(ast.iter_child_nodes(node))))


def scoped(scope, hidden=frozenset()):
    nodes = list(local_nodes(scope))
    names = set(hidden)
    for node in nodes:
        if isinstance(node, ast.arg):
            names.add(node.arg)
        elif isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
            if not isinstance(scope, ast.Module):
                names.add(node.id)
        elif isinstance(node, (ast.Import, ast.ImportFrom)) and not isinstance(
            scope, ast.Module
        ):
            names.update(item.asname or item.name.split(".")[0] for item in node.names)
        elif isinstance(node, SCOPES) and hasattr(node, "name"):
            names.add(node.name)
    aliases = {}
    for node in nodes:
        if isinstance(node, SCOPES):
            yield from scoped(node, names)
        else:
            yield node, names, aliases


def extract(source):
    tree = ast.parse(source)
    bindings, defs, values, calls, rules = {}, {}, {}, [], []
    for n in tree.body:
        if isinstance(n, ast.ImportFrom):
            for item in n.names:
                bindings[item.asname or item.name] = [
                    "." * n.level + (n.module or ""),
                    item.name,
                ]
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            # Decorators can replace the signature or even the callable.
            if n.decorator_list:
                defs.pop(n.name, None)
                continue
            args = n.args
            returns = [s.value for s in local_nodes(n) if isinstance(s, ast.Return)]
            keys = None
            if len(returns) == 1 and isinstance(returns[0], ast.Dict):
                if all(
                    isinstance(k, ast.Constant) and isinstance(k.value, str)
                    for k in returns[0].keys
                ):
                    keys = [k.value for k in returns[0].keys]
            defs[n.name] = dict(
                required=len(args.args) + len(args.posonlyargs) - len(args.defaults),
                signature=dict(
                    positional=[a.arg for a in args.posonlyargs + args.args],
                    posOnly=len(args.posonlyargs),
                    keywordOnly=[a.arg for a in args.kwonlyargs],
                    mandatory=[
                        a.arg
                        for a, d in zip(args.kwonlyargs, args.kw_defaults)
                        if d is None
                    ],
                    varargs=args.vararg is not None,
                    kwargs=args.kwarg is not None,
                ),
                keys=keys,
                line=n.lineno,
            )
        if (
            isinstance(n, ast.Assign)
            and len(n.targets) == 1
            and isinstance(n.targets[0], ast.Name)
        ):
            if isinstance(n.value, ast.Constant) and type(n.value.value) in (
                int,
                bool,
                str,
            ):
                values[n.targets[0].id] = n.value.value
    ops = {
        ast.Lt: ("<", ">="),
        ast.Gt: (">", "<="),
        ast.LtE: ("<=", ">"),
        ast.GtE: (">=", "<"),
        ast.Eq: ("===", "!=="),
        ast.NotEq: ("!==", "==="),
    }
    for n, hidden, aliases in scoped(tree):
        if isinstance(n, ast.Assign) and isinstance(n.value, ast.Call):
            for name in n.targets:
                if isinstance(name, ast.Name):
                    aliases[name.id] = n.value
        member = None
        call = n
        if (
            isinstance(n, ast.Subscript)
            and isinstance(n.slice, ast.Constant)
            and isinstance(n.slice.value, str)
        ):
            call = aliases.get(n.value.id) if isinstance(n.value, ast.Name) else n.value
            member = n.slice.value
        if (
            isinstance(call, ast.Call)
            and isinstance(call.func, ast.Name)
            and call.func.id not in hidden
            and all(k.arg is not None for k in call.keywords)
            and not any(isinstance(v, ast.Starred) for v in call.args)
        ):
            calls.append(
                dict(
                    name=call.func.id,
                    argc=len(call.args),
                    keywords=[k.arg for k in call.keywords],
                    member=member,
                    line=n.lineno,
                )
            )
        guard = isinstance(n, ast.If) and isinstance(n.body[0], ast.Raise)
        if guard or isinstance(n, ast.Assert):
            t = n.test
            if (
                isinstance(t, ast.Compare)
                and len(t.ops) == 1
                and type(t.ops[0]) in ops
                and isinstance(t.left, ast.Name)
                and isinstance(t.comparators[0], ast.Name)
                and t.left.id not in hidden
                and t.comparators[0].id not in hidden
            ):
                rules.append(
                    dict(
                        left=t.left.id,
                        right=t.comparators[0].id,
                        op=ops[type(t.ops[0])][int(guard)],
                        line=n.lineno,
                        kind="guard" if guard else "assertion",
                    )
                )
    return dict(
        bindings=bindings,
        defs=defs,
        exports={x: x for x in [*defs, *values]},
        forward={},
        calls=calls,
        values=values,
        rules=rules,
    )


output = []
for source in json.load(sys.stdin):
    try:
        output.append(extract(source))
    except (ValueError, SyntaxError, RecursionError, OverflowError):
        output.append(None)
json.dump(output, sys.stdout)

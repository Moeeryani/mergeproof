import ast
from pathlib import Path
from django.db.migrations.graph import MigrationGraph


def leaves(git, rev, directory, app):
    # Evaluate only literal dependency tuples via Python AST. Keep originals
    # for squashed migrations whose complete pre-squash lineage is present.
    graph = MigrationGraph()
    parents = {}
    for name in git("ls-tree", "-r", "--name-only", rev, directory).splitlines():
        path = Path(name)
        if not path.name[0].isdigit() or path.suffix != ".py":
            continue
        module = ast.parse(git("show", rev + ":" + name))
        cls = next(
            x
            for x in module.body
            if isinstance(x, ast.ClassDef) and x.name == "Migration"
        )
        attrs = {
            a.targets[0].id: a.value
            for a in cls.body
            if isinstance(a, ast.Assign) and isinstance(a.targets[0], ast.Name)
        }
        if "replaces" in attrs:
            for _, original in ast.literal_eval(attrs["replaces"]):
                git("cat-file", "-e", rev + ":" + directory + "/" + original + ".py")
            continue
        key = (app, path.stem)
        graph.add_node(key, None)
        parents[key] = []
        for pair in attrs["dependencies"].elts:
            if (
                isinstance(pair, ast.Tuple)
                and isinstance(pair.elts[0], ast.Constant)
                and pair.elts[0].value == app
            ):
                parents[key].append(ast.literal_eval(pair))
    for node, dependencies in parents.items():
        for dep in dependencies:
            graph.add_dependency("fixture", node, dep)
    graph.validate_consistency()
    graph.ensure_not_cyclic()
    return sorted(n for _, n in graph.leaf_nodes(app))

"""Check two historical predicate changes without importing the projects."""
import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3
from typing import Annotated

from pydantic import Field, TypeAdapter, ValidationError

from collect import PINS, git, inventory, lines, number, require


def revisions(repos, project, change):
    repo = repos[project]
    git(repo, "merge-base", "--is-ancestor", change, PINS[project])
    commit, parent = git(repo, "rev-list", "--parents", "-1", change).split()
    require(commit == change, "Expected a single-parent revision")
    return repo, (parent, change)


def page_length(repos):
    project = "ppetzold/nestjs-paginate"
    repo, pair = revisions(repos, project, "477180cb810667183fd2c6218c9a987d084da9f9")
    test = "src/paginate.spec.ts"
    spec = lines(repo, pair[1], test, 76, 91)
    request = number(r"limit: (\d+)", spec)
    cap = number(r"maxLimit: (\d+)", spec)
    expected = number(r"expect\(result.data\).toStrictEqual\(cats.slice\(0, (\d+)\)\)", spec)
    require("page: 1," in spec and request > cap > 0, "Expected an oversized first page")

    # For positive explicit inputs the JS fallback operands are unreachable.
    raw = "query.limit || config.defaultLimit || 20"
    take = {"const limit = " + raw: request,
            f"const limit = Math.min({raw}, config.maxLimit || 100);": min(request, cap)}
    counts = []
    for rev in pair:
        size = lines(repo, rev, test, 35, 41).count("repo.create(")
        source = lines(repo, rev, "src/paginate.ts", 44, 77)
        require(size == 5 and ".take(limit)" in source, "Unexpected repository fixture")
        limit = take[source.splitlines()[0].strip()]
        with closing(sqlite3.connect(":memory:")) as db:
            db.execute("CREATE TABLE items (id INTEGER PRIMARY KEY)")
            db.executemany("INSERT INTO items VALUES (?)", [(i,) for i in range(size)])
            counts.append(len(db.execute("SELECT id FROM items ORDER BY id LIMIT ?", (limit,)).fetchall()))
    require(counts[0] != expected == counts[1], "Expected page-length failure then success")
    return dict(project=project, revisions=pair, request=request, maximum=cap,
                expectedRows=expected, observedRows=counts)


def validation(repos):
    project = "vitalik/django-ninja"
    repo, pair = revisions(repos, project, "b010ba23a781281812f37beb50f4f1f14c0172f6")
    spec = lines(repo, pair[1], "tests/test_pagination.py", 376, 401)
    request = number(r"\?limit=(\d+)", spec)
    cap = number(r"MAX_LIMIT=(\d+)", spec)
    require('"loc": ["query", "limit"]' in spec and f'"le": {cap}' in spec
            and '"type": "less_than_equal"' in spec, "Different error identity")
    observed = []
    for rev in pair:
        require("from pydantic import Field" in lines(repo, rev, "ninja/__init__.py", 1, 7),
                "Unexpected field implementation")
        source = lines(repo, rev, "ninja/pagination.py", 56, 66)
        declaration = "".join(source.split("limit: int = ", 1)[1].split("offset:", 1)[0].split())
        # Whitelist only these declarations. The test's configured maximum is finite.
        bounds = {
            "Field(settings.PAGINATION_PER_PAGE,ge=1)": None,
            "Field(settings.PAGINATION_PER_PAGE,ge=1,le=settings.PAGINATION_MAX_LIMIT"
            "ifsettings.PAGINATION_MAX_LIMIT!=infelseNone,)": cap,
        }
        adapter = TypeAdapter(Annotated[int, Field(ge=1, le=bounds[declaration])])
        require(adapter.validate_python(str(cap)) == cap, "Boundary must remain accepted")
        try:
            adapter.validate_python(str(request))
            observed.append("accept")
        except ValidationError as error:
            issue, = error.errors()
            require(issue["ctx"]["le"] == cap, "Different validation bound")
            observed.append(issue["type"])
    require(observed == ["accept", "less_than_equal"], "Expected validation failure then success")
    return dict(project=project, revisions=pair, request=request, maximum=cap,
                expected="less_than_equal", observed=observed)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    repos = inventory(parser.parse_args().cache.resolve())
    print(json.dumps([page_length(repos), validation(repos)], indent=2))

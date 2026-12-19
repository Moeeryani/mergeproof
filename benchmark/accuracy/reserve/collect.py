"""Read pinned test assertions from local Git objects. Never run upstream code."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
PRIOR = "82867e472758eea07e86d3e049c0fb357d32f2bc"
PINS = json.loads((HERE / "pins.json").read_text())
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
ENV.update(GIT_NO_LAZY_FETCH="1", GIT_NO_REPLACE_OBJECTS="1", GIT_ALLOW_PROTOCOL="file",
           GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo, env=ENV, encoding="utf-8")


def inventory(cache, *, prior=PRIOR, pins=PINS, count=7, previous_ids=63123):
    # Compare all ancestors, including commits absent from first-parent history.
    seen = set(git(HERE, "grep", "-h", "-o", "-E", "[0-9a-f]{40}", prior, "--",
                   ":(top)benchmark").splitlines())
    require(len(seen) == previous_ids, "Incomplete previous benchmark inventory")
    repos = {}
    require(len(pins) == count, "Missing reserve project")
    for project, tip in pins.items():
        require(re.fullmatch(r"[\w.-]+/[\w.-]+", project) and re.fullmatch("[0-9a-f]{40}", tip),
                "Invalid pin")
        match = subprocess.run(["git", "grep", "-iqF", "-e", project, prior, "--",
                                ":(top)benchmark"], cwd=HERE, env=ENV)
        require(match.returncode == 1, f"Cannot establish project separation for {project}")
        repo = cache / project.replace("/", "--")
        require(git(repo, "rev-parse", "--is-shallow-repository").strip() == "false",
                f"Shallow history for {project}")
        history = set(git(repo, "rev-list", tip).splitlines())
        require(tip in history and not seen.intersection(history), f"History overlap for {project}")
        seen.update(history)
        repos[project] = repo
        print(project, len(history), "commits", file=sys.stderr)
    return repos


def lines(repo, rev, path, start, end):
    source = git(repo, "cat-file", "blob", rev + ":" + path).splitlines()
    require(1 <= start <= end <= len(source), f"Invalid range in {path}")
    return "\n".join(source[start - 1:end])


def number(pattern, text):
    matches = re.findall(pattern, text)
    require(len(matches) == 1, f"Expected exactly one match for {pattern}")
    return int(matches[0])


def labels(repos):
    # Locations belong to the pinned tests only. Never infer acceptance from
    # the relative sizes of the request and maximum.
    def read(start, end):
        return lines(repos[project], PINS[project], path, start, end)

    def row(ranges, field, request, maximum, outcome):
        require(request > 0 and maximum > 0, "Nonpositive pagination input")
        return dict(project=project, path=path, lines=ranges, field=field,
                    request=request, maximum=maximum, outcome=outcome)

    project = "graphql-python/graphene-django"
    path = "graphene_django/tests/test_query.py"
    for field, start, end in [("first", 672, 711), ("last", 714, 753)]:
        case = read(start, end)
        cap = number(r"RELAY_CONNECTION_MAX_LIMIT = (\d+)", case)
        n = number(r"allReporters\(" + field + r": (\d+)\)", case)
        require("assert len(result.errors) == 1" in case and
                f"Requesting {n} records" in case and
                f"exceeds the `{field}` limit of {cap} records." in case, field)
        yield row([[start, end]], field, n, cap, "reject")

    case = read(1497, 1538)
    require("assert not result2.errors" in case, "Missing boundary assertion")
    yield row([[1497, 1538]], "first", number(r'"first": (\d+)', case),
              number(r"RELAY_CONNECTION_MAX_LIMIT = (\d+)", case), "accept")
    case = read(1548, 1586)
    require("assert not result.errors" in case and "MAX_LIMIT = max_limit" in case,
            "Missing backward pagination assertion")
    maxima, = re.findall(r'parametrize\("max_limit", (\[[0-9, ]+\])\)', case)
    for cap in json.loads(maxima):
        yield row([[1548, 1586]], "last", number(r"last: (\d+)", case), cap, "accept")

    project = "nestjsx/crud"
    path = "packages/crud-typeorm/test/b.query-params.spec.ts"
    cap = number(r"maxLimit: (\d+)", read(29, 44))
    for start, end in [(221, 234), (235, 245)]:
        case = read(start, end)
        require(".get('/companies')" in case and "expect(res.status).toBe(200)" in case,
                "Missing successful companies response")
        n = number(r"setLimit\((\d+)\)", case)
        count = number(r"res.body.length\).toBe\((\d+)\)", case)
        require(count in (n, cap), "Unexpected company count")
        yield row([[29, 44], [start, end]], "limit", n, cap, "accept" if count == n else "cap")

    project = "ppetzold/nestjs-paginate"
    path = "src/paginate.spec.ts"
    case = read(524, 539)
    cap = number(r"maxLimit: (\d+)", case)
    require(f"expect(result.data).toStrictEqual(cats.slice(0, {cap}))" in case, "Missing slice")
    yield row([[524, 539]], "limit", number(r"limit: (\d+)", case), cap, "cap")

    project = "uriyyo/fastapi-pagination"
    path = "tests/test_api.py"
    for start, end, method in [(420, 459, "get"), (477, 507, "post")]:
        case = read(start, end)
        # The GET function also has an unconstrained parameterization. Select
        # only the query-default variant, once.
        marker = 'id="query-default"' if method == "get" else "size: int = Body"
        declaration, = (line for line in case.splitlines() if marker in line)
        require("assert rsp.status_code == status.HTTP_200_OK" in case, "Missing HTTP success")
        yield row([[start, end]], method + ".size", number(r'"size": (\d+)', case),
                  number(r"le=(\d+)", declaration), "accept")

    project = "vitalik/django-ninja"
    path = "tests/test_pagination.py"
    case = read(516, 518)
    cap = number(r"max_page_size=(\d+)", read(194, 197))
    require(f"assert response == {{\"items\": ITEMS[{cap}:{2 * cap}]" in case, "Missing page slice")
    yield row([[194, 197], [516, 518]], "page_size", number(r"page_size=(\d+)", case), cap, "cap")
    for start, end in [(546, 562), (593, 618)]:
        case = read(start, end)
        cap = number(r"MAX_LIMIT=(\d+)", case)
        n = number(r"\?limit=(\d+)", case)
        if '"type": "less_than_equal"' in case:
            require('"loc": ["query", "limit"]' in case and f'"le": {cap}' in case,
                    "Wrong validation error")
            outcome = "reject"
        else:
            require(f'assert response == {{"items": ITEMS[:{n}]' in case, "Missing successful response")
            outcome = "accept"
        yield row([[start, end]], "global.limit", n, cap, outcome)
    cap = number(r"max_limit=(\d+)", read(621, 628))
    for start in (631, 635):
        case = read(start, start + 1)
        n = number(r"\?limit=(\d+)", case)
        count = number(r'assert response == \{"items": ITEMS\[:(\d+)\]', case)
        require(count in (n, cap), "Unexpected endpoint count")
        yield row([[621, 628], [start, start + 1]], "endpoint.limit", n, cap,
                  "accept" if count == n else "cap")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    rows = list(labels(inventory(args.cache.resolve())))
    require(len(rows) == len({(r["project"], r["field"], r["request"], r["maximum"])
                               for r in rows}) == 15, "Missing or repeated examples")
    for item in rows:
        print(json.dumps(item, separators=(",", ":")))

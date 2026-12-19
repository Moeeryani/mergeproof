"""Reconstruct unscored pagination labels from pinned local Git objects."""
import argparse
import json
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "reserve"))
from collect import inventory, lines, number, require

PRIOR = "7fe6b71833023be70fe72d98afa417160663e4ef"
PINS = json.loads((HERE / "pins.json").read_text())


def labels(repos):
    def read(start, end, file=None):
        return lines(repos[project], PINS[project], file or path, start, end)

    def row(start, end, request, bound, observation, result):
        require(request > 0 and bound > 0, "Invalid input")
        if observation == "http":
            require(result in (200, 422), "Unexpected status")
            outcome = "reject" if result == 422 else "accept"
        else:
            require(result in (request, bound), "Unexpected observed size")
            outcome = "accept" if result == request else "cap"
        return dict(project=project, path=path, lines=[start, end], request=request,
                    maximum=bound, observation=observation, result=result, outcome=outcome)

    project = "ddnexus/pagy"
    path = "test/unit/pagy/classes/request_test.rb"
    bound = number(r"client_limit: (\d+)", read(124, 124))
    for start in (127, 133, 140):
        case = read(start, start + 2)
        yield row(start, start + 2, number(r"'limit' => '?(\d+)", case), bound,
                  "limit", number(r"resolve_limit\)\.must_equal (\d+)", case))

    project = "django-tastypie/django-tastypie"
    path = "tests/core/tests/paginator.py"
    bound = number(r"max_limit=(\d+)", read(23, 23, "tastypie/paginator.py"))
    for start in (173, 176):
        case = read(start, start + 1)
        yield row(start, start + 1, number(r"paginator\.limit = (\d+)", case), bound,
                  "limit", number(r"assertEqual\(paginator\.get_limit\(\), (\d+)", case))

    project = "feathersjs/feathers"
    path = "packages/adapter-commons/test/query.test.ts"
    for start in (115, 133):
        case = read(start, start + 2)
        yield row(start, start + 2, number(r"\$limit: (\d+)", case), number(r"max: (\d+)", case),
                  "limit", number(r"assert\.strictEqual\(filters\.\$limit, (\d+)", case))

    project = "kaminari/kaminari"
    path = "kaminari-core/test/models/active_record/scopes_test.rb"
    require("1.upto(100)" in read(31, 36) and "assert_equal 5, relation.count" in read(113, 117),
            "Missing first-page control")
    case = read(120, 125)
    yield row(120, 125, number(r"page\(1\)\.per\((\d+)\)", case),
              number(r"max_paginates_per (\d+)", case), "rows",
              number(r"assert_equal (\d+), relation\.count", case))

    project = "marshmallow-code/flask-smorest"
    path = "tests/test_pagination.py"
    default = number(r'"max_page_size": (\d+)', read(147, 147, "src/flask_smorest/pagination.py"))
    custom = number(r"CUSTOM_PAGINATION_PARAMS = \(2, 5, (\d+)\)", read(17, 17))
    require("(True, False)" in read(95, 97) and "custom_params = request.param" in read(106, 106),
            "Missing configuration matrix")
    require("if app_fixture.custom_params is False:" in read(427, 427) and
            read(429, 429).strip() == "else:", "Unexpected conditional")
    for bound, status_line in [(default, 428), (custom, 430)]:
        for start, status in [(424, 425), (426, status_line)]:
            yield row(start, status, number(r'"page_size": (\d+)', read(start, start)), bound,
                      "http", number(r"assert response\.status_code == (\d+)", read(status, status)))

    project = "spring-projects/spring-data-commons"
    path = "src/test/java/org/springframework/data/web/PageableHandlerMethodArgumentResolverUnitTests.java"
    bound = number(r"setMaxPageSize\((\d+)\)", read(309, 314))
    for start in (58, 292):
        case = read(start, start + 2)
        yield row(start, start + 2, number(r'addParameter\("size", "(\d+)"', case), bound,
                  "limit", number(r"assertSupportedAndResult\(\w+, PageRequest\.of\(\d+, (\d+)\)", case))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    repos = inventory(args.cache.resolve(), prior=PRIOR, pins=PINS, count=6, previous_ids=63161)
    rows = list(labels(repos))
    require(len(rows) == len({(r["project"], r["request"], r["maximum"]) for r in rows}) == 14,
            "Missing or repeated cases")
    require({r["project"] for r in rows if r["request"] > r["maximum"]} == set(PINS),
            "Missing over-limit test")
    for item in rows:
        print(json.dumps(item, separators=(",", ":")))

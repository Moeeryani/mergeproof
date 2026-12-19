# Pagination reference · evaluated

The [reservation commit](https://github.com/Moeeryani/mergeproof/commit/d4e61ae3b2e2f16ed36ac1d5663d582a5c95e5c1) fixed [seven projects](pins.json) and the [protocol](PROTOCOL.md) before inspecting their tests. The [15 labels](labels.jsonl) come from upstream assertions. The [identity comparison](../identity/README.md) scored constructed projections of these labels. No upstream project was executed. **This set is no longer an unseen holdout.** Reserve new projects for the next detector evaluation.

## What a label means

The question is whether a specific request succeeds. The `accept` rows have ordinary successful responses. The `cap` rows also succeed, with the response limited by the server. Only `reject` rows assert a validation error for the excess. Seven requests exceed a maximum. Four succeed and three fail. Two requests equal the maximum and six fall below it. All eight succeed. These counts describe selected test cases, with no estimate of real traffic or detector precision.

| Pinned upstream tests | Accept | Cap | Reject | Scope |
| --- | ---: | ---: | ---: | --- |
| [Graphene Django](https://github.com/graphql-python/graphene-django/blob/0e6ef22a87dfaa3c22fce62ddcd7d91d6fe1a830/graphene_django/tests/test_query.py#L672-L753) | 3 | 0 | 2 | Forward and backward pagination, including two maximum settings for the same query |
| [NestJS CRUD](https://github.com/nestjsx/crud/blob/d6d3c4ebd844d543ab71b494d424660c448a9d42/packages/crud-typeorm/test/b.query-params.spec.ts#L221-L245) | 1 | 1 | 0 | Company request status and returned count |
| [NestJS Paginate](https://github.com/ppetzold/nestjs-paginate/blob/2ea6ca648b04c3d28dae5c15b1c0ea685591b1c7/src/paginate.spec.ts#L524-L539) | 0 | 1 | 0 | Explicit positive request with a finite cap |
| [FastAPI Pagination](https://github.com/uriyyo/fastapi-pagination/blob/574baafdfc0f12d75a2565f38a14958d34b4223c/tests/test_api.py#L420-L507) | 2 | 0 | 0 | Query and body. Exclude page-zero errors and the unconstrained variant |
| [Django Ninja](https://github.com/vitalik/django-ninja/blob/c9dd485c63f08192823dba5ee8bbe5bdc0a032eb/tests/test_pagination.py#L516-L636) | 2 | 2 | 1 | Page size, global validation and per-endpoint limits |
| graphql/graphql-relay-js | — | — | — | Array length alone does not establish a configured maximum |
| nestjsx/nestjs-typeorm-paginate | — | — | — | No qualifying explicit maximum identified in reviewed tests |

Line ranges in each row are one-based and inclusive at that project's pin. The last two projects remain reserved and unlabeled. The inventory check searched the [prior benchmark tree](https://github.com/Moeeryani/mergeproof/tree/82867e472758eea07e86d3e049c0fb357d32f2bc/benchmark) for each owner/name without regard to case. No match was found. All 8,704 reachable commits were disjoint across the seven projects and absent from 63,123 distinct 40-character hex strings extracted from the earlier benchmark. Earlier manifests do not record every upstream ancestor. Copied code and other relationships can still correlate examples.

## Historical evidence

The [two probes](probe.py) use the same requests as two of the rows above. They check the immediate parent and the upstream change against the expectation added in that change. They contribute **zero additional labels**. [Recorded observations](transitions.json) contain the exact revision pairs.

- [NestJS change 477180c](https://github.com/ppetzold/nestjs-paginate/commit/477180cb810667183fd2c6218c9a987d084da9f9) added a maximum to page selection. The regression test requests 20 from five records with a maximum of two. The probe checks the exact limit expressions and applies the corresponding positive integer bounds to an in-memory SQLite table. The parent returns five rows and the changed expression returns the expected two.
- [Django Ninja change b010ba2](https://github.com/vitalik/django-ninja/commit/b010ba23a781281812f37beb50f4f1f14c0172f6) added a maximum to input validation. The probe checks the field declarations and reconstructs their bounds with Pydantic. Both accept 1,000. The parent accepts 1,001 and the revision yields the expected `less_than_equal` error at 1,000.

The probes model only the selected expressions. No upstream application, test suite, build script or repository hook ran. The examples establish external test expectations independently of detector output. They do not establish production merge failures, full application repairs or agreement with a second human reviewer. These are upstream API requests. Any future translation to a two-branch JSON or JavaScript example is a separate constructed experiment.

## Reproduce

Use a full MergeProof checkout containing 82867e4. The collection script needs Git and Python 3.10+ with the standard library. The two historical probes also need Pydantic 2. The recorded Linux run used Git 2.56.1, Python 3.12.14, SQLite 3.53.1 and Pydantic 2.13.4.

To populate an **empty** cache from the repository root, the following optional command reads public GitHub histories over HTTPS. It creates bare repositories with no checkout. Keep the cache outside this project.

```sh
set -e
dir=benchmark/accuracy/reserve
cache=$(mktemp -d)
python3 - "$dir/pins.json" "$cache" <<'PY'
import json, pathlib, subprocess, sys
for project in json.loads(pathlib.Path(sys.argv[1]).read_text()):
    target = pathlib.Path(sys.argv[2]) / project.replace("/", "--")
    subprocess.run(["git", "clone", "--bare", "--single-branch", "--no-tags",
                    "https://github.com/" + project + ".git", target], check=True)
PY
```

With the seven full histories available, run offline from the root. Set `cache` to the directory above or an existing trusted cache. The scripts use the pinned revisions even if default branches advance.

```sh
set -e
dir=benchmark/accuracy/reserve
out=$(mktemp -d)
python3 -B "$dir/collect.py" "${cache:?set cache}" > "$out/labels.jsonl"
cmp "$dir/labels.jsonl" "$out/labels.jsonl"
python3 -B "$dir/probe.py" "$cache" > "$out/transitions.json"
cmp "$dir/transitions.json" "$out/transitions.json"
```

Both files reproduced byte for byte with normal and optimized Python. Eight local negative controls rejected a changed pin count, a prior project, shared history, a changed HTTP status, a different validation field, a missing query limit, an incorrect expected row count and an unexpected bound. The [benchmark verifier](../../mergeproof-bench/README.md) passed. The installed RC.2 audit and scan of [the collection tools](https://github.com/Moeeryani/mergeproof/commit/4b31c694a3a231a77f3864439aeeac1a1e66201b) against main at 7b43f7c passed with 180 parsed inputs and no findings or coverage gaps.

# Why 1,943 audits returned REVIEW

The [stable replay](v0.3.0.jsonl) records 2,000 pinned merges in 108 projects audited with v0.3.0 (7b43f7c), Node 24 and Python 3.14 on Linux. The [earlier alpha study](../bench/README.md) retains its own 1,937 REVIEW results. The release run had 53 INCOMPLETE results, one BLOCK and three unsupported histories.

In v0.3.0 a recorded tree with no blocking finding and no reported gap defaults to REVIEW. The generic manual checklist is attached after that decision. An empty finding list cannot establish that an application worked.

| Simulation compared with recorded merge | No findings | With findings |
| --- | ---: | ---: |
| Clean and identical | 1,664 | 17 |
| Clean with different recorded resolution | 15 | 0 |
| Git conflict resolved in recorded tree | 243 | 4 |
| Total REVIEW | 1,922 | 21 |

The runner audits the recorded resolution even when Git simulation conflicts. Thus 243 empty reports still had textual conflicts during simulation. These rows must never be treated as safe automatic merges.

## Finding triage

The 21 reviews contained 61 findings. Nine concerned package contracts, seven concerned edits to existing migrations, and 15 concerned removed manifests. These 31 are requests for human review with no independently established application failure.

The other 30 were inferred npm equalities. The [independent checker](mirrors.py) uses Git blobs and Python JSON parsing. Across all REVIEW rows it selected changed manifest and lockfile pairs that existed at the merge base. It checked 75 previously equal field relationships in 21 changed pairs. Of these, 45 remained equal, one differed and 29 belonged to removed pairs.

- [Django CMS](https://github.com/django-cms/django-cms/commit/f5409b8e686d7964f2689ac180873a97c2230881) had different devDependencies in its incoming branch and recorded tree. The target agreed. This is an incoming discrepancy. Its runtime impact is unknown.
- [Redux](https://github.com/reduxjs/redux/commit/911d8b7936dd488eefe7aa8a98324082d1298565) removed five examples with their lockfiles. The old detector reported 29 missing fields in addition to five removed manifests. The new detector suppresses field comparisons only when both files disappear on the source and candidate and neither changed on the target.

The checker covers top-level lock name and version plus six package root fields. It excludes new pairs, initially unequal fields and unavailable base values. All observed field changes in this scope matched the original [detector output](findings.jsonl). One discrepancy is too little evidence for a general accuracy claim. Broader false-positive and missed-regression rates remain unknown. No runtime tests from downloaded projects were executed.

## Reproduce

Run `npm run benchmark:review` to verify project and revision alignment, reconcile original rules with detail rows, and compare the independent field events. [Results](results.json) are computed offline. The archived rows follow the [history runner](../bench/history.mjs) tuple format.

With the [history cache](../bench/README.md) populated, run from the repository root with Python 3.10+ and Node 20+. Use Python 3.14 to reproduce the source parser environment.

```sh
python3 benchmark/review/mirrors.py "$CACHE" > /tmp/mp-mirrors.json
diff -u benchmark/review/mirrors.json /tmp/mp-mirrors.json
node benchmark/review/replay.mjs "$CACHE"
```

The second command sequence checks the candidate detector on all 23 original finding-bearing revisions, including one BLOCK and one INCOMPLETE. It asserts tree identity, unchanged verdicts and exact remaining findings. It does not rerun the full detector on empty rows. For a fresh full run follow the history runner instructions with a separate output directory.

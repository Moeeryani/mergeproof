# RC.2 follow-up verification

[Plan and project reservation at d92ce60](https://github.com/Moeeryani/mergeproof/commit/d92ce60f3a36225ef13b027cf6e06e748f4c4c4f) · [Criteria](PLAN.md) · [Local results](results.jsonl) · [Unscored pagination labels](labels.jsonl)

**Keep publication on hold.** This automated review uses the [frozen package](../identity/README.md#candidate-verification) at 7fe6b71. A second reviewer has yet to assess the exclusions and suppression behavior. These authored examples cannot establish production accuracy.

## Stock comparisons and policy

The [replay](replay.mjs) reads the base, both parents and Git's merged tree. It matches two orders to inventory by exact SKU using a separate map. All parents had enough stock. The merge includes a third, unrelated low-stock item. Six inventory orders and five stock combinations give 30 distinct trees. Both audit directions agreed with Git and each other.

| Unit | Result |
| --- | --- |
| 60 matching product pairs | All 24 shortages warned. All 36 equal or sufficient pairs stayed clear. |
| 120 unrelated pairs | No inferred comparison or warning |
| 30 merged trees | 12 PASS, 12 REVIEW with one shortage, 6 REVIEW with two shortages |

The reference assumes one batch per product and no substitution or shared stock. The replay verifies the file, escaped path, base position, selected SKU and failing suggestion IDs. Use a declared rule for cross-product constraints.

In a separate test, each original warning suppressed itself in memory. Only the provider's sibling identifier changed between trees. The request had no identifier. We reused each old fingerprint on the new warning. All twelve raw findings survived evaluation.

| Change to a SKU or service | Old suppression applied to the new warning |
| --- | --- |
| Case, integer to string, integer value, or last character of a 128-character string | 8 REVIEW. All eight fingerprints changed. |
| Last character of a 129-character string or a nested object property | 4 PASS. All four fingerprints stayed the same. |

**Recheck suppressions when a record changes.** Outside the [supported identity range](../../../docs/discovery.md#product-identity-and-suppressions) a policy can hide a new warning at the same paths. Inspect the raw finding before reusing a suppression. No suppression was saved.

## Executable JavaScript checks

Node executed 84 snapshots of 21 locally authored merges per version. The harness checks each source against Git before writing only the authored strings into a new directory. Only the specified RangeError counts as rejection. No base or parent rejected. Both audit directions used the same Git tree. We count each merge once.

| Guard with maximum 16 | Requests that threw | Comparisons retained out of 3 | Requests flagged |
| --- | --- | ---: | --- |
| Direct | 17 | 3 | 17 |
| Request getter | 17 | 0 | None |
| Maximum getter | 17 | 0 | None |
| Request plus one via getter | 16, 17 | 0 | None |
| Request minus one via getter | None | 0 | None |
| Getter capped at maximum | None | 0 | None |
| Shadowed getter returning four | None | 0 | None |

The direct failure produced a merge-induced E2 source-constraint warning. **Four runtime failures received PASS** with complete reported coverage and zero unresolved references. For all 18 indirect cases there was no retained comparison, including 14 safe executions. A complete static report does not establish that a guard ran. Preserve the safe controls when assessing any future change.

## Reserved pagination evidence

The [six pins](pins.json) precede test inspection. No upstream code ran. No detector scored these projects. Keep the [14 assertions](labels.jsonl) out of development. Pin a separate candidate and protocol before evaluation. The three rejections come from a single framework. The rows are correlated and provide no estimate of production prevalence.

| Test source | Evidence and exclusions |
| --- | --- |
| [Pagy](https://github.com/ddnexus/pagy/blob/c3cf3db2a79851afb048daa7eda6d6e7b0199ad8/test/unit/pagy/classes/request_test.rb#L123-L143) | Bound 50. Resolved limits for 30, 100 and nested 40. Exclude requests with client control disabled. |
| [Tastypie](https://github.com/django-tastypie/django-tastypie/blob/7832e56fc766a9c791f6e066942fbc06da13921e/tests/core/tests/paginator.py#L142-L181) | Explicit values 1000 and 1001 with [default maximum 1000](https://github.com/django-tastypie/django-tastypie/blob/7832e56fc766a9c791f6e066942fbc06da13921e/tastypie/paginator.py#L23). Exclude constructor fallback limits. |
| [Feathers](https://github.com/feathersjs/feathers/blob/8cf71e0184182449dc8a8e1f31df7c7580ffd6b3/packages/adapter-commons/test/query.test.ts#L114-L136) | Requests 20 and 100 under maximum 10 with and without a default. Exclude invalid input. |
| [Kaminari](https://github.com/kaminari/kaminari/blob/e3d7834dbafef40ad48935e0623aec2ca93eb7d8/kaminari-core/test/models/active_record/scopes_test.rb#L112-L129) | First page returns four of five requested with maximum four. Check seeded rows and the uncapped control. Exclude chained zero-size calls. |
| [Flask-Smorest](https://github.com/marshmallow-code/flask-smorest/blob/fcd7206fa6e7ca29fdbf16862f8b83aa4f926b96/tests/test_pagination.py#L413-L430) | Requests 11 and 101 under [default 100](https://github.com/marshmallow-code/flask-smorest/blob/fcd7206fa6e7ca29fdbf16862f8b83aa4f926b96/src/flask_smorest/pagination.py#L147) and custom 10. Count each configuration once across equivalent views. |
| [Spring Data Commons](https://github.com/spring-projects/spring-data-commons/blob/c9a867ea9a6293ebe93f64cc27a6cb1ba2391dcf/src/test/java/org/springframework/data/web/PageableHandlerMethodArgumentResolverUnitTests.java#L53-L60) | Size 200 resolves to 100. [Size 10 and resolver setup](https://github.com/spring-projects/spring-data-commons/blob/c9a867ea9a6293ebe93f64cc27a6cb1ba2391dcf/src/test/java/org/springframework/data/web/PageableHandlerMethodArgumentResolverUnitTests.java#L285-L314) supply a smaller control and the bound. Exclude duplicate resolver variants. |

Each row uses inclusive line numbers at its pin. A resolved limit, returned row count and HTTP status describe different observations. Six over-limit cases cap a limit or row count, three reject with HTTP 422 and five controls succeed. Only the HTTP tests establish a status code.

No owner/name appeared in the benchmark at 7fe6b71. The 14,767 reachable commit IDs were disjoint across the six histories and absent from the 63,161 recorded 40-digit hex strings. A separate local comparison found no overlap with the 8,704 commits in the [previous seven histories](../reserve/pins.json). Earlier benchmark records omit some ancestors. Copied code can still correlate projects.

## Reproduction and pending review

Run at the repository root. Use a trusted, verified installation of the RC.2 archive with SHA-256 `e74e66a24f7d54a7d9f3079c0cb79ffa048bc3aa4a1124c46aa003f637b976ea`. Set CANDIDATE to its package directory and OUT to a private directory outside the checkout. The local results were identical with Node 20.20.2, 22.24.0, 24.22.3 and 26.15.1 on Linux with Git 2.56.1.

```sh
set -e
dir=benchmark/accuracy/review
node "$dir/replay.mjs" "$CANDIDATE" > "$OUT/results.jsonl"
cmp "$dir/results.jsonl" "$OUT/results.jsonl"
```

For the separate offline label check, supply full local histories under CACHE as `owner--repository`. The [bare clone procedure](../reserve/README.md#reproduce) works with `dir=benchmark/accuracy/review`. Use a full MergeProof checkout containing 7fe6b71. The recorded run used Python 3.12.14.

```sh
python3 -I -B "$dir/reserve.py" "$CACHE" > "$OUT/labels.jsonl"
cmp "$dir/labels.jsonl" "$OUT/labels.jsonl"
```

A second reviewer should independently identify which orders can consume each batch, inspect the [exclusion and fingerprint code](../../../skills/mergeproof/scripts/discover.mjs) and check both sides of the [declared substitution and ambiguous identity tests](../../../tests/limit-identity.test.mjs). Record disagreements, revision and reviewer before considering that gate complete. Check deployment policies for suppressions relying on unsupported identifiers.

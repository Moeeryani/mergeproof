# RC.3 accuracy checks

[Protocol](PLAN.md) · [Input labels](labels.json) · [Candidate code](https://github.com/Moeeryani/mergeproof/commit/3f9eb4ceb563398e12cc9954c938af3618e1ae77) · [Release record](../../../docs/verification/v0.4.0-rc.3.md)

**The original inferred-limit target is still open.** On the [44 development merges](../PROTOCOL.md), all five failing JavaScript cases warned. The 32 JSON cases still have eight true and four false warnings, zero observed misses and 20 true negatives. That gives 8/12 precision, or 66.7% (95% Wilson interval 39.1–86.2%), below the 85% target. Eight unrelated SKU pairs had no comparison. The four false warnings involve different service names without evidence of the intended destination. A real caller can use another service's limit. A successful cap and a rejection can also have identical numeric inputs. Retain the warning when these questions remain open.

## Reserved before implementation

The [project reservation](https://github.com/Moeeryani/mergeproof/commit/9754374) and [assertions](https://github.com/Moeeryani/mergeproof/commit/3bf89bf) predate the implementation. The two histories contained 94 and 12 commits respectively. Their reachable commits were disjoint from each other and from 63,240 recorded 40-character hex strings under benchmark at 85a9f82. Neither project name appeared there. Previous records omit some ancestors. Copied examples could overlap.

[RC.2](baseline.jsonl) and [RC.3](candidate.jsonl) used the same twelve trees. For each case the harness pins both parents **before** a real Git merge, checks the resulting tree and compares the decisions in both directions. The generated modules import numeric constants and a getter. No upstream package is installed or executed. A numeric model check also compares each clamp result to the exact upstream assertion, including fractional values outside the integer witness facility.

| Upstream assertions projected into synthetic merges | RC.2 | RC.3 |
| --- | --- | --- |
| 6 valid clamp cases, including both overflows | 6 INCOMPLETE | 6 PASS with both bounds checked |
| 5 in-range values | 5 PASS | 5 PASS |
| 1 value above the upper bound | 1 REVIEW | 1 REVIEW with matching witness |

The upstream assertions establish numeric behavior. They do not establish that any project suffered these merge failures. Both projects are now seen. The [six pagination projects](../review/README.md#reserved-pagination-evidence) remain unscored.

## Development controls

- The [numeric boundary check](boundaries.mjs) compares four clamp expressions against the median of three finite numbers after a JSON round trip. It covers 3,168 expression and input combinations, including fractional values and equal bounds. Ten additional controls cover expression and resolution budgets, overflow and conditional selection. These are evaluator checks outside the merge scores.
- The [20 earlier identity projections](../identity/candidate.jsonl) reproduced byte for byte. The 15 previously seen pagination projections still contain three true warnings and four false warnings on accepted requests. None supplies executable enforcement semantics.

- The [63-row follow-up](review.jsonl) retains both the actual Git comparisons and the [authored JavaScript checks](../review/PLAN.md). All five real throws in those fixtures still warned. Three safe capped results changed from INCOMPLETE to PASS with resolved comparisons. Three shadowed calls changed from PASS without a comparison to INCOMPLETE. The 30 inventory cases and 12 suppression changes were unchanged.
- The [18 routing and unit controls](relationships.jsonl) were constructed **after** implementation. They cross two caller destinations and two providers with requests below, at and above the bound. A second group compares monetary and row-count limits. The fixture contract specifies a hard rejection. RC.2 produced three true and three false warnings. RC.3 preserved the three true warnings and removed the three false warnings. The other twelve controls stayed clear. This tests the new behavior with explicit metadata. Keep the result separate from the original 32 JSON cases and production accuracy.
- The previous [14 numeric and identity projections](../guards/candidate.jsonl) reproduced without changes. Never combine hand-built controls, repeated runs, projections or unlabeled historical trees into one accuracy rate.

## Reproduce

From a clean RC.3 checkout, verify both npm packages using the [release kit](../../../docs/verification/rc.3/README.md). Set RC2 and RC3 to the absolute paths of the respective trusted installed package roots. Set OUT to a fresh private temporary directory. The earlier `--revised` flag preserves the RC.2 expectations. Use `--rc3` for the new behavior.

```sh
set -eu
d=benchmark/accuracy/rc3
node "$d/boundaries.mjs" "$RC3"
node benchmark/accuracy/identity/replay.mjs "$RC3" > "$OUT/identity.jsonl"
cmp benchmark/accuracy/identity/candidate.jsonl "$OUT/identity.jsonl"
node "$d/replay.mjs" "$RC2" > "$OUT/baseline.jsonl"
node "$d/replay.mjs" "$RC3" > "$OUT/candidate.jsonl"
node "$d/relationships.mjs" "$RC2" "$RC3" > "$OUT/relationships.jsonl"
node benchmark/accuracy/review/replay.mjs "$RC3" --rc3 > "$OUT/review.jsonl"
for file in baseline candidate relationships review; do
  cmp "$d/$file.jsonl" "$OUT/$file.jsonl"
done
node benchmark/accuracy/guards/project.mjs "$RC3" > "$OUT/guards.jsonl"
cmp benchmark/accuracy/guards/candidate.jsonl "$OUT/guards.jsonl"
node benchmark/accuracy/replay.mjs > "$OUT/development.jsonl"
```

To check upstream labels separately, use full local bare histories for the two [pins](pins.json) under CACHE as `owner--repository`. Run `python3 -I -B benchmark/accuracy/rc3/verify.py "$CACHE"` from a full MergeProof checkout. The verifier reads Git objects as data. It needs no project dependencies or network access.

# RC.4 accuracy and coverage

[Protocol](PLAN.md) · [Pinned package source](https://github.com/Moeeryani/mergeproof/commit/205e63d208a5523af1a0be33101dd10677ceeae4) · [Scorecard](score.json) · [Review worksheet](../../../docs/verification/rc.4/review.md)

**The emitted warnings meet the development target. Four decisions still need a person.** RC.4 separates a verified numeric mismatch from an assumed route. If a request and maximum belong to differently named top-level services, a numeric mismatch alone cannot establish which provider the client uses. An unverified mismatch now yields INCOMPLETE with the endpoints and the four numeric states. It cannot be promoted automatically to a hard rule. This changes the evidence exit status from 0 for REVIEW to 3 for INCOMPLETE. An integration that fails on exit 3 may require more intervention.

## Frozen development set

The [original cases](../cases.mjs), [replay](../replay.mjs) and [scorer](../../mergeproof-bench/score.mjs) stayed unchanged. All 44 distinct merged trees were checked in both directions. Count each tree once. Compare [RC.3](baseline.jsonl) and [RC.4](candidate.jsonl) using the same labels and endpoints. The [cross-check](score.mjs) retains every expected positive in the recall denominator even if a decision is incomplete.

| Original 32 JSON cases | RC.3 | RC.4 |
| --- | ---: | ---: |
| Correct warnings | 8 | 8 |
| False warnings | 4 | 0 |
| Missed labeled violations | 0 | 0 |
| Negative cases with PASS | 20 | 20 |
| Negative cases with INCOMPLETE | 0 | 4 |
| Completed decisions | 32/32 | 28/32 |
| Warning precision | 8/12 (66.7%) | 8/8 (100%) |
| Recall | 8/8 (100%) | 8/8 (100%) |
| Correct alerts among warnings plus incomplete decisions | 8/12 | 8/12 |

The warning precision and recall point estimates exceed the 85% and 90% development targets. The 95% Wilson interval for each RC.4 estimate is **67.6%–100%**. The eight warnings occur in correlated fixtures. The lower bound is below target. The total number of cases needing attention stayed at twelve. The original scorer counts all 24 negative cases without warnings in its TN field, including four abstentions. Eight unrelated SKU pairs had no inferred comparison in either version. No false blocks occurred under default policy. The twelve separate JavaScript rows were unchanged, including all five detected failures.

**Counterexample.** Suppose an external caller actually submits the oversized request to the other service and the server rejects it. The two config files can look identical to an unrelated pair. The [external-caller test](../../../tests/service-routing.test.mjs) verifies an unresolved mismatch, no standalone warning and no PASS. Under that hypothetical hard contract it is a missed warning. A known dependency should be declared explicitly. The route search can miss indirect consumers. See [assumptions and migration](../../../docs/discovery.md).

## Two reserved routes

The [project reservation](https://github.com/Moeeryani/mergeproof/commit/8c644a8) and [operation selection](https://github.com/Moeeryani/mergeproof/commit/61907a3) precede the detector. The [verifier](verify.py) checked 2,730 and 2,344 reachable commits respectively. The histories were disjoint from each other and from 63,332 recorded 40-digit hex strings under benchmark at 563a5c1. The initial check against 3c0852c covered 63,274 such strings. Missing ancestors and code reuse can still correlate projects.

- The [frontend product request](https://github.com/GoogleCloudPlatform/microservices-demo/blob/a90a1c8ae12a847ede134c2c2731e7af721cd437/kubernetes-manifests/frontend.yaml#L69-L70) identifies productcatalogservice on port 3550.
- The [load generator](https://github.com/GoogleCloudPlatform/bank-of-anthos/blob/8914958e4f68fbc9aff2bd10bde360b337d485ab/kubernetes-manifests/loadgenerator.yaml#L43-L44) identifies frontend on port 80.

The [projection](routes.mjs) translates those literal addresses and Service ports to a common JSON shape. The two applications supply routing evidence only. Page sizes, hard rejections and paired changes are constructed. On [12 trees](routes.jsonl) RC.3 compared both providers, issuing two correct and two false warnings. RC.4 selected the addressed provider in every case, retained the two correct warnings, removed the two false ones and completed all twelve decisions. These projects now count as seen. Keep this evidence separate from production accuracy and the original JSON score.

## Existing limits

The [51 earlier arithmetic, unit and pagination controls](../limits/README.md) retained their stored outcomes. All six successful caps with direct program evidence cleared, while the same requests without enforcement code still generated six false warnings. The three rejections still warned. The [earlier pagination projections](../identity/README.md) also retain four false warnings. Different cohorts have different inputs. Do not pool them or treat them as new holdouts.

## Reproduce offline

Use a full checkout and [verified installations](../../../docs/verification/rc.4/review.md) with RC3, RC4 and OUT set to absolute paths. Run from a clean checkout of the RC.4 evidence revision. The replay reads synthetic repository contents as data. The optional label check needs both full local bare histories from [pins.json](pins.json) under CACHE as owner--repository.

```sh
set -eu
d=benchmark/accuracy/rc4
mkdir "$OUT/base"
git archive 563a5c1 | tar -xf - -C "$OUT/base"
node "$OUT/base/benchmark/accuracy/replay.mjs" > "$OUT/baseline.jsonl"
node benchmark/accuracy/replay.mjs > "$OUT/candidate.jsonl"
node "$d/score.mjs" "$OUT/baseline.jsonl" "$OUT/candidate.jsonl" > "$OUT/score.json"
node "$d/routes.mjs" "$RC3" "$RC4" > "$OUT/routes.jsonl"
for file in baseline.jsonl candidate.jsonl score.json routes.jsonl; do
  cmp "$d/$file" "$OUT/$file"
done
```

To check route provenance separately run `python3 -I -B benchmark/accuracy/rc4/verify.py "$CACHE"`. This never installs or executes upstream projects.

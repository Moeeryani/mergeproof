# Guard and suppression checks for RC.2

[Plan](PLAN.md) · [Pinned inputs](labels.json) · [Previous results](baseline.jsonl) · [Revised results](candidate.jsonl) · [Revised controls](review.jsonl)

The [reservation](https://github.com/Moeeryani/mergeproof/commit/b610219) and [upstream expectations](https://github.com/Moeeryani/mergeproof/commit/5aa73e6) preceded the [detector changes](https://github.com/Moeeryani/mergeproof/commit/7b809f9). The verified packages correspond to 0e039ff and 9b48b9d. This is an automated comparison. Independent human review and production evidence remain open.

## Upstream test projections

The [replay](project.mjs) builds new Git histories from the selected inputs. Both audit directions agreed with Git and each other. Each numeric case is one merged tree. Each identity case compares two observations on the same paths. Some cases share the same original tree. All 14 labels have now been used. Keep them out of future holdouts.

| Upstream behavior | Cases | Previous | Revised |
| --- | ---: | --- | --- |
| Rejected inputs | 4 | 4 missed | 4 REVIEW |
| Valid inputs | 4 | 4 PASS without a comparison | 4 PASS with a comparison |
| Changed structured identity | 4 | 4 stale suppressions | 4 REVIEW |
| Equal structured identity | 2 | 2 suppressions retained | 2 suppressions retained |

The [Valibot](https://github.com/fabian-hiller/valibot/blob/7dff0e22295f6a044f85c8ba69ea189903608a4b/library/src/actions/maxValue/maxValue.test.ts#L249-L251) and [Superstruct](https://github.com/ianstormtaylor/superstruct/tree/e414c8afd3b69f6bc0173b8ee25f71d8e5694f01/test/validation/max) tests specify accepted and rejected values. The fixtures place those values behind an authored numeric getter. The [equality examples](https://github.com/epoberezkin/fast-deep-equal/blob/a8e7172b6c411ec320d6045fd4afbd2abc1b4bde/spec/tests.js#L129-L173) supply nested records and arrays. The replay uses their structural equality as a criterion for reusing a warning suppression. In every case the original raw warning remained visible in the findings. No upstream code ran. These tests do not establish production precision or application behavior.

## Previously seen controls

On the [executable review](../review/README.md), all 84 authored JavaScript snapshots executed as expected. All five failing merges produced a merge-induced E2 warning, up from one. Thirteen safe merges passed. The three remaining safe cases use a capped getter with a call to Math.min. The static analyzer cannot verify that body. All four snapshots of each such case are unknown, so the evidence verdict is INCOMPLETE. The three shadowed controls produced no comparison. They cannot be counted as successful proofs.

All 12 identity changes prevented suppression reuse, including the four previous misses. The 30 inventory merges were unchanged, with 24 shortages detected and zero unrelated warnings. See [migration guidance](../../../docs/discovery.md#product-identity-and-suppressions).

The [44-case development replay](../replay.mjs) identified all five failing JavaScript guards with no false warnings. The eight true warnings and four false warnings among 32 JSON cases were unchanged. The original [pagination and stock projections](../identity/README.md) reproduced byte for byte. A successful capped response can have exactly the same two numeric inputs as a rejection. Distinct service names can identify a real caller and provider. Neither fact alone safely disproves the relationship. Keep the [six additional pagination projects](../review/README.md#reserved-pagination-evidence) unscored for a separate evaluation.

The 80 beta.2 cases now detect all four formerly missed getter violations. Six passing getter cases retain their verdict. Four unrelated charge and limit warnings remain. [Measurement tests](../../../tests/measurement.test.mjs) compare the original tree, direction and labels on each replay. The historical dashboard remains unchanged.

## Reproduce locally

Use a clean repository with the history at 0e039ff. Supply BASE and CANDIDATE as absolute paths to trusted, verified installed package directories and OUT as a private directory outside the checkout. For the optional source check, place the three [bare histories](pins.json) in CACHE under owner--repository names.

```sh
set -e
dir=benchmark/accuracy/guards
python3 -I -B "$dir/verify.py" "$CACHE"
node "$dir/project.mjs" "$BASE" > "$OUT/before.jsonl"
cmp "$dir/baseline.jsonl" "$OUT/before.jsonl"
node "$dir/project.mjs" "$CANDIDATE" > "$OUT/after.jsonl"
cmp "$dir/candidate.jsonl" "$OUT/after.jsonl"
node benchmark/accuracy/review/replay.mjs "$CANDIDATE" --revised > "$OUT/review.jsonl"
cmp "$dir/review.jsonl" "$OUT/review.jsonl"
node benchmark/accuracy/replay.mjs > "$OUT/development.jsonl"
node --test tests/guard-getters.test.mjs tests/limit-identity.test.mjs tests/measurement.test.mjs
```

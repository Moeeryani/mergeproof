# RC.7 caller evidence and effective precision

[Precommitted plan](PLAN.md) · [Raw controls](contracts.json) · [Independent pilot](INDEPENDENT.md) · [Review worksheet](../../../docs/verification/rc.7/review.md)

**The original 85% gate remains open.** The frozen 32 JSON cases have eight correctly alerted violations, no false alerts, 20 complete negatives and four unresolved cross-service relationships. Effective precision is 8/12 (66.7%) and recall is 8/8. Count each alert or incomplete result once. Keep the 12 other JavaScript cases as regression checks.

The original four trees carry only input values and service names. One deployment rejects any request above the configured maximum. Another enforces only a same-service maximum. These behaviors disagree on the same tree, as the [counterexample](../rc5/counterexample.mjs) shows. At eight true positives, at least three of the four unresolved decisions would need verified resolution to reach 8/9 (88.9%). Additional unrelated correct alerts cannot help this fixed group. The current checker rejects an unsupported conversion to PASS. Obtain the actual deployed caller and enforcement contract before proposing any separately reviewed evidence change.

## What explicit code changes

The [new experiment](contracts.mjs) keeps all 16 pagination inputs and both layouts. It adds two small, unchanged modules to each case. One module re-exports the two JSON defaults. The other defines the operation. Each resulting tree is distinct from the original. For every case, execute the authored code on the base, target, source and combined inputs in a separate disposable directory. Verify all rejection outcomes and exact capped values. Compare installed impact audits in both directions. Do not run upstream application code.

| Caller behavior | RC.6 attention | RC.7 attention | RC.7 effective precision | RC.7 recall |
| --- | ---: | ---: | ---: | ---: |
| Reject oversize within the same service | 8 | 4 | 4/4 | 4/4 |
| Reject oversize across services | 16 | 8 | 8/8 | 8/8 |
| Return a capped value | 8 | 0 | Undefined | Undefined |

The scoped rule eliminated four false alerts. The shared rule previously left 16 incomplete source comparisons, including eight real alerts. The new check resolves those operands while retaining each violation once. The cap eliminated eight false alerts. No RC.7 result was incomplete or blocking in these groups. Effective precision rose from 50% to 100% for each rejection rule. The 95% Wilson intervals are 51.0%–100% for 4/4 and 67.6%–100% for 8/8. Neither establishes 85% in production. There are no positives and no remaining alerts in the capped group. Do not count an empty denominator as perfect precision or pool any of these groups.

## Reproduce the checks

Use the installed roots and OUT from the [offline review](../../../docs/verification/rc.7/review.md). The raw replay uses the current feature checkout. The last command returns 1 for the unmet threshold. Exit 2 means invalid data.

```sh
node benchmark/accuracy/replay.mjs > "$OUT/raw.jsonl"
cmp benchmark/accuracy/rc4/candidate.jsonl "$OUT/raw.jsonl"
node benchmark/accuracy/rc5/counterexample.mjs
node --test benchmark/accuracy/rc6/gate.test.mjs
node benchmark/accuracy/rc6/gate.mjs "$OUT/raw.jsonl" --require-target
```

Use RC4 and RC5 from the earlier kits and bare EXPRESS and MONGOOSE repositories from the [RC.6 procedure](../rc6/README.md#reproduce-offline). Only the result key changes for the historical comparison. All earlier snapshots and labels remain pinned.

```sh
set -eu
node benchmark/accuracy/rc5/replay.mjs "$RC4" "$RC7" --rc7 > "$OUT/effective.json"
cmp benchmark/accuracy/rc5/score.json "$OUT/effective.json"
node benchmark/accuracy/rc6/boundaries.mjs "$RC7" --rc7
node benchmark/accuracy/rc6/operations.mjs "$RC5" "$RC7" --rc7 > "$OUT/operations.json"
cmp benchmark/accuracy/rc6/operations.json "$OUT/operations.json"
node benchmark/accuracy/rc6/history.mjs "$RC5" "$RC7" "$EXPRESS" "$MONGOOSE" --rc7 > "$OUT/history.jsonl"
sed 's/"rc7":/"rc6":/g' "$OUT/history.jsonl" | cmp benchmark/accuracy/rc6/history.jsonl -
```

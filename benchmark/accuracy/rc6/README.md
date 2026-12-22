# RC.6 real merge replay and pagination controls

[Protocol](PLAN.md) · [Raw merge observations](history.jsonl) · [Paired operations](operations.json) · [Independent review worksheet](../../../docs/verification/rc.6/review.md)

**The original gate remains open at 8/12 effective precision (66.7%).** Four different-service mismatches still require a person. Their [counterexample](../rc5/counterexample.mjs) admits two incompatible outcomes on the same Git trees. The evidence changes below apply when a project actually supplies code or configuration. They cannot establish independence from service names.

## Real histories

The projects and sampling rule were [reserved](https://github.com/Moeeryani/mergeproof/commit/89f3e91) before inspection. We selected all 19 eligible Express merges and the latest 20 Mongoose merges. The two histories, 98 and 356 commits, overlapped neither each other nor 63,378 earlier benchmark identifiers. Each release analyzed both orders of the real parents plus the recorded merge. No upstream application, dependency, database or test was run.

| Scope | PASS | REVIEW | BLOCK | INCOMPLETE | CONFLICT |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original parent order | 38 | 0 | 0 | 0 | 1 |
| Reversed parents | 37 | 1 | 0 | 0 | 1 |
| Recorded merge | 39 | 0 | 0 | 0 | 0 |

The counts are per release. Both releases agreed on every recorded observation. Both reconstructions matched the actual tree for 38 merges. The recorded run uses the committed resolution when a reconstruction conflicts. These counts measure repeatability. A PASS covers only the automated checks performed. There is no production precision or recall estimate from this table.

- [Mongoose d5b84d4](https://github.com/aravindnc/mongoose-paginate-v2/commit/d5b84d48919242e42173f325c53da2a876d83918) conflicts in CHANGELOG.md and package.json. The recorded tree retains both conflict paths in the report and passes the checks on its resolved content.
- [Mongoose d4d8db5](https://github.com/aravindnc/mongoose-paginate-v2/commit/d4d8db5382f8c1ba981ed3037673accda54901e0) changes the manifest version to 1.9.0 on the first parent, while both lock versions remain 1.8.5. The base and second parent agree at 1.8.5. Reversing the parents produces two incoming mirror warnings on the same tree. With the original order the mismatch is already on the target. These checks were added after inspection and carry no independent label.

Two [preselected repair checks](PLAN.md#evidence-locked-before-implementation) examined committed source and assertions. For Express the base and target computed offsets before capping. The other parent, reconstruction and recorded merge normalized malformed limits and applied the cap before calculating the offset. For Mongoose the base and target passed shared options into counting. The other parent and both merged trees removed limit and skip before counting. Each fix was already present in one parent. Neither is evidence of a new defect caused by a merge.

## Controlled comparison

A separate experiment translated the two Express maximum assignments to standalone JS consumers. Each maximum (20 and 40) has requests below, at, above and at 100. A paired rejecting implementation uses identical numbers. The 16 trees test a specific semantic difference. They are constructed examples with authored rejection controls.

| Result | RC.5 | RC.6 |
| --- | ---: | ---: |
| Correct alerts | 4 | 4 |
| False alerts | 4 | 0 |
| Missed labeled violations | 0 | 0 |
| Incomplete decisions | 0 | 0 |
| Effective precision | 4/8 (50%) | 4/4 (100%) |
| Recall | 4/4 | 4/4 |

The 95% Wilson interval for 4/4 is 51.0%–100%. The result meets the target on this small experiment. Count every decision needing attention once, including incomplete results. The separate Mongoose count control remained PASS with a requested limit of 200 and 100 available records. Do not pool these outcomes with the real histories or the earlier 32 original, 32 guarded and 12 configured cases. Keep both new projects out of future unseen samples.

## Reproduce offline

Use the [review procedure](../../../docs/verification/rc.6/review.md) for installed RC5 and RC6 roots. Use a full feature checkout and complete local bare clones of [Express](https://github.com/expressjs/express-paginate) and [Mongoose](https://github.com/aravindnc/mongoose-paginate-v2) containing the pins in the plan. Set EXPRESS and MONGOOSE to their absolute paths. Use disposable writable clones because Git writes reconstructed objects. Keep hooks and external merge drivers disabled.

```sh
set -eu
out=$(mktemp -d)
d=benchmark/accuracy/rc6
node "$d/history.mjs" "$RC5" "$RC6" "$EXPRESS" "$MONGOOSE" > "$out/history.jsonl"
cmp "$d/history.jsonl" "$out/history.jsonl"
node "$d/operations.mjs" "$RC5" "$RC6" > "$out/operations.json"
cmp "$d/operations.json" "$out/operations.json"
node benchmark/accuracy/replay.mjs > "$out/raw.jsonl"
cmp benchmark/accuracy/rc4/candidate.jsonl "$out/raw.jsonl"
node benchmark/accuracy/rc5/counterexample.mjs
```

For the earlier guarded and environment cases use RC4 from the [previous kit](../../../docs/verification/rc.5/README.md) and run `node benchmark/accuracy/rc5/replay.mjs "$RC4" "$RC6" --rc6`. Compare to [the pinned score](../rc5/score.json) byte for byte.

## Check the original gate

Use the fresh raw replay produced above. The [gate check](gate.mjs) independently recomputes effective precision and recall. It validates all 44 trees against the frozen diagnostic and counts only the 32 JSON rows. It does not trust a summary. An observed incomplete result counts once. A missed positive on an incomplete row still counts against recall. The checker rejects erased comparisons, converted silent passes and changed labels. It assumes the existing comparison semantics. A new way of demonstrating a safe case would need its own reviewed evidence before changing these expectations.

```sh
node --test benchmark/accuracy/rc6/gate.test.mjs
node benchmark/accuracy/rc6/gate.mjs "$out/raw.jsonl"
node benchmark/accuracy/rc6/gate.mjs "$out/raw.jsonl" --require-target
```

The optional final command exits 1 on RC.6. This is the [unmet target](gate.json). Exit 2 denotes an invalid replay. The ordinary report prints the same score without enforcing the threshold.

## Post-implementation controls

Run `node benchmark/accuracy/rc6/boundaries.mjs "$RC6"` to compare deep audits, scans and repeat scans in both directions. These controls use the exact inventory budgets of 256 eligible files, 32,768 fields and depth 12, then exceed each by one. At the boundary a unique route can exclude an unrelated provider. An added nested duplicate restores the comparison and removing it permits the exclusion again, even with the same cache. An exceeded budget keeps the advisory. These cases are excluded from all accuracy scores.

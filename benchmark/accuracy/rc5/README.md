# RC.5 effective precision

**The original 85% gate remains open.** The four ambiguous cases can be resolved when the consumer's service comparison is in Git. The original files omit it. The [protocol](PLAN.md) and [operation labels](labels.json) were committed before implementation. The [results](score.json) record actual merged tree IDs, both releases and the 95% Wilson intervals.

| Diagnostic | Trees | RC.4 effective precision | RC.5 effective precision | RC.5 recall | RC.5 incomplete |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original JSON | 32 | 8/12 (66.7%) | 8/12 (66.7%) | 8/8 | 4 |
| Same values with consumer evidence | 32 | 8/12 (66.7%) | 8/8 (100%) | 8/8 | 0 |
| New deployment projections | 12 | 2/4 (50%) | 2/2 (100%) | 2/2 | 0 |

Each tree needing attention counts once, including incomplete results. A missed violation counts against recall even if coverage is incomplete. No false blocks occurred. The releases agree on the 12 additional original JavaScript cases. Never sum the rows. The second group reuses 16 inventory trees and adds a module to 16 pagination trees. The final group translates two real configurations into hypothetical pagination checks. Neither group estimates production performance. The effective precision intervals span 39.1%–86.2%, 67.6%–100% and 34.2%–100%, respectively.

## What the four cases tell us

A request from alpha grows to 25 or 26 while beta lowers its maximum to 24. The snapshots contain no destination, consumer or enforcement logic. The [frozen label](../PROTOCOL.md) describes two independent services. A program outside Git could instead send the same request to beta and get rejected. Both deployments give the scanner byte-identical Git trees. The [counterexample](counterexample.mjs) shows the opposite outcomes on all four tree IDs. Inferring safety from the names would lose the only indication of the latter failure.

At eight correct alerts the 85% target permits at most one other decision requiring attention. At least three of these four cases would need genuine evidence. RC.5 leaves all four visible, with the endpoints and four arithmetic states. No labels, route hints, suppressions or policy rules enter the original replay. The warning-only ratio is still 8/8.

## Where the change works

For the paired check, the only added input is a standalone consumer that checks strict service equality and throws for excessive page size. The same guard appears on both safe and failing pagination cases. RC.4 still warned on the four independent oversize pairs. RC.5 establishes the relationship from the actual imports and condition. An unconditional rejection, an extra consumer or a changed guard retains the warning. Declared hard rules still apply.

For the configuration check, one frontend lookup and one catalog search each have two potential providers. RC.5 follows an explicit address binding and retains the correct comparison on every tree. A change to a different provider no longer raises an alert. The tests do not establish any real failure in those upstream applications. Treat these two histories as seen for future evaluation. Read the [scope and assumptions](../../../docs/discovery.md#rc5-pagination-evidence).

## Reproduce offline

Use trusted installed RC4 and RC5 roots from the [review instructions](../../../docs/verification/rc.5/review.md). Run from the feature checkout. Each installed package sees both parent orders on the same Git objects. The ordinary replay and scorer stay unchanged.

```sh
set -eu
out=$(mktemp -d)
node benchmark/accuracy/replay.mjs > "$out/raw.jsonl"
cmp "$out/raw.jsonl" benchmark/accuracy/rc4/candidate.jsonl
node benchmark/accuracy/rc4/score.mjs benchmark/accuracy/rc4/baseline.jsonl "$out/raw.jsonl" > "$out/raw.json"
cmp "$out/raw.json" benchmark/accuracy/rc4/score.json
node benchmark/accuracy/rc5/replay.mjs "$RC4" "$RC5" > "$out/score.json"
cmp "$out/score.json" benchmark/accuracy/rc5/score.json
node benchmark/accuracy/rc5/counterexample.mjs
```

To check the upstream inputs separately, use full local histories containing the pinned commits and their relevant blobs in [plan order](PLAN.md). In a full MergeProof checkout run `python3 -IB benchmark/accuracy/rc5/verify.py "$OTEL" "$RETAIL"`. The offline verifier checks the selected bindings and names, the provider ports and commit overlap with each other and 63,348 prior benchmark identifiers. The retail search endpoint is configured but search defaults to disabled. Its case assumes an enabled caller. This check cannot validate the hypothetical rejection behavior or establish that the application used the operation.

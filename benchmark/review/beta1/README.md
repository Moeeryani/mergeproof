# v0.3.1-beta.1 verification

The candidate uses the same pins as [v0.3.0](../README.md). Source changes are in the marker scanner, package comparison, npm mirror discovery and report wording. REVIEW retains its previous exit status. The measurements below have different units and should be read separately.

## Controlled checks

| Test | Positives caught | Negative controls without alerts | Missed | Extra |
| --- | ---: | ---: | ---: | ---: |
| Git conflict sequences | 72 | 120 | 0 | 0 |
| Node conditional exports | 8 | 4 | 0 | 0 |
| Additional Git diff3 cases | 28 | 56 | 0 | 0 |
| Business rules | 72 | 72 | 0 | 0 |

[Git and Node probes](../probes.mjs) use Git-generated conflicts, malformed controls and real Node require and import resolution. Before correction, the detector missed 64 marker sequences and eight changed export resolutions and flagged four malformed marker controls. The corrections require ordered matching delimiters, recognize a leading byte order mark and additional file types, and consider declaration order within export conditions. Reordering subpaths alone does not trigger a finding. An export advisory calls for consumer review. The CLI does not execute the package to resolve every possible condition.

The initial probes informed the fixes. The [additional diff3 cases](../holdout.mjs) use different widths, file types and ancestor sections. They check the exact opening line, incomplete sequences and resolved files. A complete sequence embedded intentionally in a literal can still look like a conflict. The marker rule covers widths of seven or longer in selected file types.

The [business controls](../business.mjs) use 24 real Git merges of generated inputs with six independent acceptance predicates per merge. Checkout, stock, payment, locale, access and feature conditions pass at the base and in each parent. An actual checkout of the merge supplies expected outcomes. MergeProof gets no explicit policy and must infer the relationships. [Counts by rule](business.json) include both branch orientations. These are controlled inputs, with no claim that every project uses the same business rules.

## Historical scope

The [Python checker](../history_oracle.py) reads Git blobs independently. It labels delimiter sequences in changed source files, package manifest deletions, field changes and numbered migration edits relative to the recorded first parent. It compares JSON values structurally. The separate Node probes cover order-sensitive exports. Each comparison uses revision, path and rule plus field or line where applicable. The checker does not infer whether downstream consumers actually break.

[Recorded rows](candidate.jsonl) are in the history runner format. [Finding details](details.json) include all rules. [Score](score.json) counts extra and missed labels within the four checked categories. Unrelated rules are outside this score. See [npm mirror analysis](../README.md) for the separate deletion check. Repository software is never run in this historical study.

## Reproduce

Use Node 24, Python 3.14 and Git 2.56 on Linux for the closest comparison. The bundled score works offline. The full history runner expects a disposable bare repository cache as described in the [history guide](../../bench/README.md). Use an absolute CACHE path. Run from the repository root.

```sh
node benchmark/review/score.mjs
node benchmark/review/probes.mjs
node benchmark/review/holdout.mjs
node benchmark/review/business.mjs
OUT=$(mktemp -d)
python3 benchmark/review/history_oracle.py "$CACHE" > "$OUT/oracle.json"
node benchmark/bench/history.mjs "$CACHE" 0 1 "$OUT/details"
node benchmark/bench/summarize.mjs "$CACHE" "$OUT/candidate.jsonl"
node benchmark/review/score.mjs "$OUT" "$OUT/details"
node benchmark/review/replay.mjs "$CACHE"
node benchmark/bench/resolution.mjs "$CACHE"
```

Parallel runs may divide the history command into shards by replacing 0 and 1 with the zero-based shard number and total shard count. Wait for all shards before summarizing. Parser availability and time limits can affect gap counts.

## Recorded results

The [run](stats.json) attempted all 2,000 pinned merges across 108 repositories. It verified 1,997 trees. Three histories with multiple best merge bases remained unsupported. There were 1,944 REVIEW outcomes (21 with findings), 52 INCOMPLETE and one BLOCK. Git simulation had conflicts on 270 histories. The block was the previously confirmed Laravel Sanctum marker sequence.

The independent checker examined 8,198 changed files for marker sequences and 2,045 package fields. All 32 independently observed events matched (15 deleted manifests, nine field changes, seven migration edits, one marker sequence). There were no additional or missing alerts in these categories. These are structural observations. They do not measure overall business regression precision or recall.

Five rows changed since v0.3.0. One Redux cleanup lost 29 redundant mirror alerts while retaining five manifest warnings. Four Django comparisons had fewer skipped source versions and gaps, including one move from INCOMPLETE to REVIEW. None gained or lost findings. The parser did not change, so these coverage differences should not be credited to the fixes.

# Beta 2 validation

The [recorded-tree replay](candidate.jsonl) uses the same 2,000 pinned commits as [beta 1](../beta1/README.md). [Verification](verification.json) traces the 52 previously incomplete cases and three unsupported records to their original revisions. [Details](details.json) retain per-ancestor input counts, diagnostics, and findings for reviews with special handling. The [score](score.json) compares historical observations with the separate Git and Python checker. Its change list compares with v0.3.0. The [beta comparison](verify.py) separately checks that earlier beta findings and recorded resolution differences were preserved.

## What changed

- Git still simulates each merge using its own merge machinery. Each actual best ancestor gets a separate comparison with the same recorded tree. The verifier compares those IDs with Git directly. The supported maximum is eight. Django Treebeard, Uvicorn and Prettier each had two. The Prettier merge changed package exports. Both ancestors produced the same advisory, shown once.
- CommonJS scripts with Node shebangs and ambient TypeScript declarations use appropriate parser modes. The module budget increased to 3,000, the JavaScript limit to 4 million characters within existing blob and aggregate limits, and Python parsing uses smaller batches.
- Server templates, configured compiler examples, translation extraction samples and formatter harness inputs are classified separately. They are outside the ordinary module model. File presence, Git comparisons and applicable marker scans still run. These classifications use heuristics. Inspect semantic.nonModules when applying the result to a new project.
- TypeScript declaration collisions and certain TSX assignment diagnostics are disclosed in semantic.diagnostics. Their bindings cannot support contract claims. The CLI and HTML report display scope notes. Zero INCOMPLETE verdicts would not mean every source version was semantically modeled.

## Independent tests

The [external sample](external.jsonl) uses six repositories outside the 108-project replay. We selected up to 15 first-parent two-parent merges and up to 15 non-merge package updates per pinned tip. Git verified 76 recorded merges and 90 updates. A separate Python checker compared engines, exports, main, type and peerDependencies in the root package manifest. Six changed fields across four comparisons matched. The other 162 comparisons had no unexpected root package-contract alert. This measures structural change detection only. It does not establish consumer impact or product-wide accuracy.

We also [rechecked six real upstream migration repairs](repairs.jsonl) using the [independent Django graph procedure](../../frameworks/README.md). The Django Helpdesk revision contained Python 2 print statements. A bounded parser fallback preserves the operand and line numbers, with recovery disclosed under semantic.legacyPrint. No historical application or repository configuration was executed.

## Reproduce

Use Node 24, Git 2.56, Python 3.14 and complete bare clones. The two offline commands validate the bundled evidence.

```sh
node benchmark/review/score.mjs benchmark/review/beta2
python3 benchmark/review/beta2/verify.py
```

For fresh observations, follow the [history cache setup](../../bench/README.md). Set CACHE to that absolute path. EXTRA is a separate cache of bare clones listed in [external pins](external-pins.json), named owner--repo. Set OUT to a new directory.

```sh
node benchmark/bench/history.mjs "$CACHE" 0 1 "$OUT/details"
node benchmark/bench/summarize.mjs "$CACHE" "$OUT/candidate.jsonl"
python3 benchmark/review/history_oracle.py "$CACHE" --all-bases > "$OUT/oracle.json"
node benchmark/review/score.mjs "$OUT" "$OUT/details"
python3 benchmark/review/beta2/verify.py "$CACHE"
python3 benchmark/review/beta2/external.py "$EXTRA" > "$OUT/labels.json"
node benchmark/review/beta2/external.mjs "$EXTRA" "$OUT/labels.json" > "$OUT/external.jsonl"
```

Use the [framework instructions](../../frameworks/README.md) for the separate migration repair study. The history runner can split work into shards as described in beta 1. CPU contention and Python version can change coverage.

## Results and limitations

The [run](stats.json) verified 2,000 recorded trees with no unsupported rows. Git simulation reported conflicts on 272 of those merges. Recorded resolutions were inspected even when the simulation conflicted. There were 1,999 REVIEW outcomes, including 23 with findings, and one previously verified BLOCK in Laravel Sanctum. No INCOMPLETE or unresolved syntax skips remained in this corpus. Of the earlier 52 incomplete comparisons, 22 have no additional scope notes, 10 have non-module inputs only, four have diagnostics only and 16 have both.

Across all base views we classified 20,333 formatter input occurrences, 16 compiler samples, 10 templates and two translation inputs separately. These counts include repeated appearances across revisions. There were 16 declaration collision and five TSX assignment diagnostics. These files have no inferred contracts. This is a change in scope as well as a parser improvement.

The independent checker read 8,408 changed files for marker sequences and compared 2,070 package fields. All 33 observed structural events in the four scored categories matched. Two deleted-import findings and one inferred equality are outside those four categories. No general precision or recall estimate follows from these results.

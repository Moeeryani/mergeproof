# Alpha.1 verdict replay

The [decisions](decisions.jsonl) and [counts](stats.json) compare two policies applied to each of the same 2,000 recorded trees. Rows contain the merge SHA, legacy verdict, evidence verdict, raw finding count and coverage reason keys. Reasons overlap. Each project follows the [pinned order](../../bench/merges.json).

## Reproduction

Use Node 24, Git 2.56, Python 3.14 and the [bare history cache](../../bench/README.md). Set CACHE to an absolute directory of complete bare clones named owner--repository. Use an empty local output directory outside the checkout. No historical tests, package installs or project scripts run. Local intermediate files contain reports, paths and rule details. Only publish the compact decision outputs.

```sh
OUT=$(mktemp -d)
node benchmark/review/alpha1/replay.mjs "$CACHE" "$OUT/reports"
node benchmark/review/alpha1/compare.mjs "$OUT/reports" "$OUT/result"
python3 benchmark/review/alpha1/verify.py "$OUT/result"
cmp "$OUT/result/decisions.jsonl" benchmark/review/alpha1/decisions.jsonl
cmp "$OUT/result/stats.json" benchmark/review/alpha1/stats.json
```

To split the first command across workers, append a zero-based shard number and total after the reports directory. Complete all shards before comparison. For example use 0 2 and 1 2. The replay checks each actual tree against Git and refuses to overwrite raw reports. Comparison checks parent order, legacy verdict, conflicts, gaps, syntax skips, rule list and resolution delta against [beta.2](../beta2/README.md) before applying the new policy. The offline verifier checks row alignment, transitions and totals using the published reason keys. Run it without arguments to verify this checkout. It does not independently discover parser gaps or establish ground truth.

## Interpretation

A PASS means no active findings or reported limitations for the selected checks. An unresolved source guard, discovery skip, excluded input, recovered syntax, diagnostic or possible rule cap prevents that conclusion. A recorded tree may pass even when the original simulation conflicted. The tree is the historical resolution. These observations do not establish defect precision, recall or the safety of a proposed automatic resolution.

## Results on 16 December 2026

The two shards verified all 2,000 recorded trees in 108 repositories. Every legacy tuple matched beta.2. We collected the raw reports while developing the policy, then evaluated them with the committed alpha decision module. No detector logic changed during collection. The offline verifier reconciled all 2,000 transitions.

| Legacy | Evidence mode | Trees | Explanation |
| --- | --- | ---: | --- |
| REVIEW | PASS | 1,902 | No raw finding and no reported scope limitation |
| REVIEW | REVIEW | 16 | Active advisory findings with complete selected scope |
| REVIEW | INCOMPLETE | 81 | At least one coverage limitation, including seven trees that retained findings |
| BLOCK | BLOCK | 1 | The [Sanctum resolution](https://github.com/laravel/sanctum/commit/91e51b8cc59eeb3fbb95e5de99e18c5fb76e751b) still contained conflict markers |

All 36 raw findings across 24 trees remain available. Among the 81 incomplete rows, 47 had discovery skips or truncations, 29 excluded inputs, 20 parser diagnostics and 19 unresolved candidate guards. These are counts of affected trees with overlapping reasons. For example, [this Prettier merge](https://github.com/prettier/prettier/commit/0a0a16cb97b259a54da10121e5946912cecaafa7) retained a finding alongside both exclusions and skipped discovery inputs. No suppressions or strict policy were applied.

The 1,902 scoped passes are **not verified safe merges**. The [beta.2 limitations](../beta2/README.md#results-and-limitations) still apply. No accuracy claim follows from fewer REVIEW outcomes.

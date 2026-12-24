# Benchmark plan

[Prospective accuracy gate](benchmark/accuracy/v2/README.md) freezes behavior and trees before predictions. Keep the original RC.6 diagnostic visible. Neither authored replication substitutes for independent production evidence.

[RC.7 caller evidence](benchmark/accuracy/rc7/README.md) improves the two rejection groups to 4/4 and 8/8 effective precision. The original 8/12 diagnostic is unchanged. [Blind pilot intake](benchmark/accuracy/rc7/INDEPENDENT.md) reserves 40 real merges for independent labeling. No production score is available.

[RC.4 precision and coverage](benchmark/accuracy/rc4/README.md) reports 8 correct warnings out of 8 on the original JSON diagnostic. Four cases moved to INCOMPLETE. Counting all items needing attention gives 8/12. The two reserved application routes supply twelve separate synthetic projections. Treat those projects as seen.

[Limit and arithmetic follow-up](benchmark/accuracy/limits/README.md) compares 51 constructed trees. All six accepted oversize requests still warned with bare JSON. Direct evidence of a cap cleared those warnings while preserving all three warnings for rejected requests. The six pagination projects now count as seen.

[RC.3 verification](benchmark/accuracy/rc3/README.md) compares twelve preselected numeric projections and repeats the development cases. The 18 additional routing and unit controls measure behavior given explicit metadata. Keep them separate from the original inferred-limit score of 8 correct warnings out of 12 and from independent production evidence.

[Beta.2 results and limitations](docs/verification/v0.4.0-beta.2.md) Â· [Reproduction and offline dashboard](benchmark/mergeproof-bench/README.md)

The local replay covers 18,589 historical merges from 403 projects. It also tests 256 repaired manifest discrepancies, 6,000 constructed catalog merges and 80 boundary cases. The advisory precision target was missed for inferred limits. Structural repairs and hypothetical controls do not establish production accuracy.

[Stable REVIEW baseline and independent npm checks](benchmark/review/README.md)

Separate [controlled cases](benchmark/README.md), [history](benchmark/bench/README.md), [reconstructed merges](benchmark/registry/README.md) and [framework studies](benchmark/frameworks/README.md). Tree agreement verifies reconstruction only.

The [RC.2 accuracy investigation](docs/verification/v0.4.0-rc.2-accuracy.md) isolates the inferred-limit warnings and missed JavaScript guards in 44 paired and boundary cases. Its results are separate from the beta.2 scores. The [identity comparison](benchmark/accuracy/identity/README.md) evaluates the subsequent fix on separate pagination and stock projections. Pagination still produced four false warnings on successful capped responses. Both sets now count as seen.

The [follow-up verification](benchmark/accuracy/review/README.md) compares 30 stock merges with an exact SKU join and 21 JavaScript merges with actual execution. The static audit missed four failures behind calls. A separate set of 14 public pagination assertions remains reserved and unscored.

The [revised guard checks](benchmark/accuracy/guards/README.md) reproduce all five failing guards as warnings and retain all 12 warnings on changed identifiers. Three safe capped getter calls remain unresolved. The [large scan comparison](docs/verification/v0.4.0-rc.2-guards.md#large-repository-control) records both default omissions and an explicit full scan of the synthetic fixture.

## Proposed v0.4.0-beta.2 targets

| Measure | Target |
| --- | --- |
| Public repositories / historical attempts | 250+ / 10,000+ |
| Independent historical regressions / verified repairs | 100+ / 100+ |
| Reconstructed conflicts / negative controls | 1,000+ / 5,000+ |
| Language ecosystems / automated tests | 5+ / 250+ |
| Blocking / advisory precision | â‰¥98% / â‰¥85% |
| Recall on supported labeled cases | â‰¥90% |
| False blocks on independently verified safe merges | â‰¤0.5% |
| Deterministic reproducibility / blocks with evidence | 100% / 100% |
| Silent analysis failures | 0 |

Reserve unseen projects before tuning. Require an external oracle such as a failing test and upstream repair. Match the failure identity across revisions. Publish confusion matrices by detector, denominators, confidence intervals, unsupported cases and unscored observations. Keep unlabeled cases out of accuracy calculations. Disclose hardware, runtime, peak memory and change size. Target warm audits under 1, 5, 15 and 60 seconds on small, medium, large and very large monorepo workloads respectively. Define workload sizes before timing.

## Local alpha.6 performance protocol

The [synthetic benchmark](benchmark/performance.mjs) defines small, medium, large and very large workloads as 100, 800, 3,000 and 12,000 TypeScript modules. Two files change across two packages. Background modules have distinct content. A third, unchanged module re-exports a function across the changed boundary. A direct check of the consumer identifies the expected return-field failure. The benchmark pre-packs each repository before timing and uses a fresh worker for each scan. It records a cold sample, three alternating reference and warm pairs and a one-file edit. The reference uses the synchronous impact audit with evidence in a fresh process. The scan uses a 384 MiB worker old-space limit and a private cache.

Report median elapsed times, signed differences and raw samples. The time thresholds above are planning targets. The largest fixture deliberately exceeds the parsing ceiling and cannot count as complete coverage even if its timing falls within target. Keep this experiment separate from public-repository evaluation. See the [recorded run](docs/verification/v0.4.0-alpha.6.md).

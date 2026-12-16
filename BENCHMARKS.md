# Benchmark plan

[Stable REVIEW baseline and independent npm checks](benchmark/review/README.md)

Separate [controlled cases](benchmark/README.md), [history](benchmark/bench/README.md), [reconstructed merges](benchmark/registry/README.md) and [framework studies](benchmark/frameworks/README.md). Tree agreement verifies reconstruction only.

## Proposed v0.4.0-beta.2 targets

| Measure | Target |
| --- | --- |
| Public repositories / historical attempts | 250+ / 10,000+ |
| Independent historical regressions / verified repairs | 100+ / 100+ |
| Reconstructed conflicts / negative controls | 1,000+ / 5,000+ |
| Language ecosystems / automated tests | 5+ / 250+ |
| Blocking / advisory precision | ≥98% / ≥85% |
| Recall on supported labeled cases | ≥90% |
| False blocks on independently verified safe merges | ≤0.5% |
| Deterministic reproducibility / blocks with evidence | 100% / 100% |
| Silent analysis failures | 0 |

Reserve unseen projects before tuning. Require an external oracle such as a failing test and upstream repair. Match the failure identity across revisions. Publish confusion matrices by detector, denominators, confidence intervals, unsupported cases and unscored observations. Keep unlabeled cases out of accuracy calculations. Disclose hardware, runtime, peak memory and change size. Target warm audits under 1, 5, 15 and 60 seconds on small, medium, large and very large monorepo workloads respectively. Define workload sizes before timing.

# Success metrics

Use a voluntary cohort. The primary measure is returning projects. An audit counts when a participant reviews a result for real committed refs and records a decision such as investigate, repair or proceed. Exclude demos and automated retries. A clean result can be useful.

| Measure | Definition and source | Decision |
| --- | --- | --- |
| Reach | Weekly net stars, GitHub unique visitors within the reported window, npm downloads by version and search clicks, separately | Identify discovery channels. Downloads include automation |
| Activation | Unique consenting projects reporting a first real decision within seven days / enrolled projects with seven days elapsed | Observe the first run if activation falls |
| Time to value | Median minutes from install start to first decision among completions. Report abandoned attempts alongside | Fix the slowest repeated step |
| Retention | Activated projects with a second distinct pair on days 22–28 / activated projects old enough for follow-up | Interview non-returners. Also count projects with two distinct pairs in a rolling 28 days for [growth](GROWTH_PLAN.md) |
| Utility | Confirmed actionable reports / adjudicated finding reports, split by rule. Count pending and empty REVIEWs separately | Review noise before increasing promotion |
| Community | Unique external contributors, accepted cases with safe controls, median hours to first human response and unanswered count | Rotate reviewers when backlog grows |
| Reliability | Completed inspections / attempts, errors, skips, unsupported cases, scope notes, p50 and p95 duration by workload | Investigate silent failures immediately |

## Accuracy is a separate study

Use independent labels and fixed holdouts. By detector and evidence tier report TP, FP, FN, TN, precision TP/(TP+FP), recall TP/(TP+FN) and false blocks / verified safe merges. Count misses even when the tool returns an empty REVIEW on a supported positive. Report abstentions, incomplete and unlabeled rows separately with coverage. Include denominators and 95% Wilson intervals for proportions, disclose project clustering and show per-project variation. Use N/A for zero denominators. [Targets](BENCHMARKS.md) are future goals.

## Collection and review

No new telemetry. With consent assign a random project code. Collect week, self-reported channel, elapsed minutes, decision, whether the pair changed and follow-up status. Avoid source, paths, identifiers from Git, reports and private repository names. Keep outreach details separately. Allow withdrawal and delete raw cohort notes after 90 days. Report nonresponse and selection bias. Do not combine weekly unique visitor counts into monthly uniques.

Each Friday the maintainer records window, version, channel, numerator, denominator, unknowns, previous value, support hours and next action. At day 30 compare mature cohorts and revisit monthly. Example only, if 4 of 10 mature projects return and 3 never respond, report 4/10 observed with 3 unknown. Avoid ranking channels on tiny samples.

See [Measurement and decisions](MARKETING.md#8-measurement-and-decisions) in the standalone marketing plan.

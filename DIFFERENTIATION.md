# Why choose MergeProof?

> Git says your branches merge cleanly. MergeProof checks whether they still work together.

Lead with the question a maintainer can verify. Did both parents satisfy the same checkout rule, and did combining them break it? Show the four values and the repair before showing a feature list.

| Situation | Recommendation | Evidence to show |
| --- | --- | --- |
| Two unmerged tips, no CI access | Try a local deep audit | [Source demo](LAUNCH_PLAYBOOK.md), including uncovered behavior |
| Known cross-file invariant | Encode it and rerun on each pair | [Explicit rule and safe control](COMPETITIVE_BENCHMARKS.md) |
| Queue already runs a failing test | Keep the queue. Try MergeProof only if parent attribution speeds diagnosis | Time to find the exact interaction with and without the report |
| Conflict resolution, security review or provider conformance | Start with a [specialist](COMPETITORS.md) | Inspect the resolved tree or add a complementary contract where useful |

## Proof and limits

The defensible advantage to build is a collection of independently labeled failures, safe neighbors and verified repairs, with reproducible commands. Prioritize cases missed by existing workflows. Track the setup minutes and additional true findings per repository. Remove claims that cannot be reproduced.

A static suggestion can be wrong. A clean Git merge can be unsafe. A REVIEW can have zero findings. The [beta.2 replay](benchmark/review/beta2/README.md) had 1,999 REVIEWs, only 23 with findings, and one BLOCK. Thirty previously incomplete cases retain scope notes. Never advertise 2,000 detected bugs, general accuracy, exclusive capabilities or guaranteed safety.

Before investing in a new integration, ask five maintainers to diagnose paired examples in alternating tool order. Record correct attribution, time, errors and whether they would keep the extra step. If the existing workflow performs as well, publish that result and focus on uncovered cases. Keep future combination matrices and automated repairs in the [roadmap](docs/releases/v0.4.0.md).

See [Differentiation and evidence](MARKETING.md#3-differentiation-and-evidence) in the standalone marketing plan.

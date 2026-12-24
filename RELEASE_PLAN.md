# MergeProof release plan

[v0.4.0](https://github.com/Moeeryani/mergeproof/releases/tag/v0.4.0) is stable on [npm](https://www.npmjs.com/package/@moeeryani/mergeproof/v/0.4.0) and GitHub. See the [distribution checks](docs/verification/v0.4.0.md) for tested commands and open validation work. Earlier publication holds below describe previous milestones.

## Historical notes

**v0.3.1 stable preparation · Blocked on native checks.** [Agent handover](HANDOVER.md) · [Verification so far](docs/verification/v0.3.1.md)

[v0.4.0-rc.7](docs/verification/v0.4.0-rc.7.md) traces a forwarded consumer and prepares a [40-merge blind pilot](benchmark/accuracy/rc7/INDEPENDENT.md). The original effective precision gate remains open at 8/12. Follow the [remaining gates](docs/releases/v0.4.0.md#rc7--caller-evidence-and-independent-validation) before any distribution decision.

[v0.4.0-rc.6](docs/verification/v0.4.0-rc.6.md) adds conditional cap checks and hardens service routing. [Real merge observations and controlled comparisons](benchmark/accuracy/rc6/README.md) remain separate. The original effective precision gate is open at 8/12. Follow the [remaining gates](docs/releases/v0.4.0.md#rc6--real-merge-validation-and-hardening). Keep publication on hold and preserve the 0.3.1 release order.

| Sequence | Milestones | Scope |
| --- | --- | --- |
| 1–4 | [0.3.1](docs/releases/v0.3.1.md) beta.1, beta.2, rc.1, stable | Baseline and compatible fixes |
| 5–10 | [0.4.0](docs/releases/v0.4.0.md) alpha.1–6 | Verdicts, analysis, worktrees, repairs and performance |
| 11–13 | 0.4.0 beta.1–3 | Integrations, independent evaluation and external testing |
| 14–21 | 0.4.0 rc.1, rc.2, rc.3, rc.4, rc.5, rc.6, rc.7, stable | Freeze, independent verification and launch |

Unchecked items are planned. Mark active work In progress, Implemented, Blocked or Deferred alongside each item. Check an item only after verification and link evidence. Preserve earlier commitments when adding scope. Document reasons and a destination milestone for every deferral. Carry unresolved items into the next readiness review.

Use the [checklist](RELEASE_CHECKLIST.md) at every stage. See [testing](TESTING.md), [benchmark targets](BENCHMARKS.md), [security](SECURITY.md), [contributing](CONTRIBUTING.md), [changelog](CHANGELOG.md) and [existing validation commitments](ROADMAP.md).

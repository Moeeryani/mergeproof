# MergeProof release plan

**v0.3.1 stable preparation · Blocked on native checks.** [Agent handover](HANDOVER.md) · [Verification so far](docs/verification/v0.3.1.md)

[v0.4.0-rc.1](docs/verification/v0.4.0-rc.1.md) is frozen for local verification on feature/v0.4.0. [RC.2](docs/releases/v0.4.0.md#rc2--independent-verification) is next. Keep native Windows and macOS checks and voluntary developer sessions open through the readiness review. Outstanding 0.3.1 checks still gate the release sequence. Keep npm latest on the last verified stable release. Development work and published releases are tracked separately.

| Sequence | Milestones | Scope |
| --- | --- | --- |
| 1–4 | [0.3.1](docs/releases/v0.3.1.md) beta.1, beta.2, rc.1, stable | Baseline and compatible fixes |
| 5–10 | [0.4.0](docs/releases/v0.4.0.md) alpha.1–6 | Verdicts, analysis, worktrees, repairs and performance |
| 11–13 | 0.4.0 beta.1–3 | Integrations, independent evaluation and external testing |
| 14–16 | 0.4.0 rc.1, rc.2, stable | Freeze, independent verification and launch |

Unchecked items are planned. Mark active work In progress, Implemented, Blocked or Deferred alongside each item. Check an item only after verification and link evidence. Preserve earlier commitments when adding scope. Document reasons and a destination milestone for every deferral. Carry unresolved items into the next readiness review.

Use the [checklist](RELEASE_CHECKLIST.md) at every stage. See [testing](TESTING.md), [benchmark targets](BENCHMARKS.md), [security](SECURITY.md), [contributing](CONTRIBUTING.md), [changelog](CHANGELOG.md) and [existing validation commitments](ROADMAP.md).

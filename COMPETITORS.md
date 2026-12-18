# Competitive feature matrix

Documentation review on 2026-12-16. Each product name links to the source inspected. These are documented workflows, with our assessment of where a separate check helps. A missing capability in a guide is unknown. Editions, configurations and custom integrations can change the answer. Git, MergeProof and oasdiff have a [local comparison here](COMPETITIVE_BENCHMARKS.md).

| Tool | Primary input | Useful capability | What to check separately for the checkout case |
| --- | --- | --- | --- |
| [MergeProof RC](docs/guide.md) | Two refs and common history | Simulate and inspect the combination, compare declared rules across snapshots | Unsupported semantics, environment and actual payment behavior |
| [Git](https://git-scm.com/docs/git-merge) | Histories | Three-way integration and conflict reporting | A successful merge alone leaves the amount unchecked |
| [Mergiraf](https://mergiraf.org/) | Diverging files | Tree-aware resolution for supported languages | Two valid edits in different files can still interact |
| [SemanticMerge](https://community.chocolatey.org/packages/semanticmerge) | Historical merge tool listing | 2013 package and [Plastic SCM’s JavaScript parser](https://github.com/PlasticSCM/js-semantic-external-parser/blob/a0838535ea4a7f4610783f7a72159787dd6a6884/jsparser/package.json) confirm historical language tooling | Current distribution, structure-aware behavior and supported languages unverified. Exclude from rankings |
| [CodeRabbit](https://docs.coderabbit.ai/) | Code changes and review context | Automated review and team standards | Record whether both tips were provided and the numeric contradiction identified |
| [Greptile](https://www.greptile.com/docs/introduction) | PR and codebase context | Repository-aware review with configurable standards | Test visibility of the other unmerged change |
| [Qodo](https://docs.qodo.ai/) | PR and project standards | Automated contextual review and governance | Separate a suggested risk from a reproduced failure |
| [GitHub Copilot](https://docs.github.com/en/copilot/concepts/agents/code-review) | Local changes or PR | Review feedback and suggested fixes | Recheck suggestions against both parents |
| [Mergify](https://docs.mergify.com/merge-queue/) | Queue order, rules and CI | Tests queued changes together with their predecessors | Which configured check exercises checkout? |
| [Graphite](https://graphite.com/docs/graphite-merge-queue) | Stacks and queue | Automates rebases and integration of stacked changes | Measure whether the stack check reports the offending pair |
| [GitHub Merge Queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue) | Target plus earlier queued changes | Required checks on a combined revision | A passing check covers only the assertions it runs |
| [Semgrep](https://docs.semgrep.dev/) | Source and rules | Customizable code scanning | Record the effort to express the invariant and compare revisions |
| [SonarQube Server](https://docs.sonarsource.com/sonarqube-server/discovering/code-analysis/pull-request-analysis) | PR changes | Quality gate on new code | Inspect interactions outside new lines |
| [CodeQL](https://codeql.github.com/docs/codeql-overview/about-codeql/) | Code database and queries | Programmable analysis across code | Budget for query design and per-snapshot extraction |
| [GitButler](https://docs.gitbutler.com/) | Parallel branches | Work on changes together and manage conflicts | Run a behavior check on the intended combination |
| [Git worktree](https://git-scm.com/docs/git-worktree) | Refs | Independent working trees sharing repository data | Choose and test the integration tree |
| [Worktrunk](https://worktrunk.dev/) | Worktrees and agent tasks | Automates creation, switching and merging | Supply the check that distinguishes safe and broken combinations |
| [Pact](https://docs.pact.io/) | Consumer and provider interactions | Executable expectations and provider verification | Include the changed amount in the interaction and compare versions |
| [oasdiff](https://www.oasdiff.com/) | OpenAPI revisions | Breaking change review for API specifications | A changed business limit may leave the spec untouched |

## What would change the recommendation?

Queues plus an existing checkout test are a strong substitute for catching the break. Pact may offer better evidence at a service boundary. An AI reviewer with both tips may spot the issue without configuration. Test whether explicit parent attribution and local reproduction save enough diagnosis time to justify a second tool. Ask about false alarms and setup costs before recommending adoption.

Recheck links, edition and release notes each quarter and before public comparisons. Save the exact configuration and counterexamples. For SemanticMerge obtain a current vendor source and licensed build first. The former branded homepage returned unrelated material during review.

See [Competitive landscape](MARKETING.md#2-competitive-landscape) in the standalone marketing plan.

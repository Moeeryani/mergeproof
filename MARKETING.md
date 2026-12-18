# MergeProof marketing and growth strategy

16 December 2026 · Standalone planning edition · [Repository](https://github.com/Moeeryani/mergeproof) · [Agent handover](https://github.com/Moeeryani/mergeproof/blob/feature/v0.3.1/HANDOVER.md)

**Recommendation.** Start with maintainers reviewing two individually valid changes. Show them a checkout that fails by four units after a clean merge. Ask them to reproduce it, challenge it with a safe example and try a second comparison in their own project.

Seven public projects in this review already describe related cross-branch problems. The strongest message to test is whether seeing all four snapshots helps a developer diagnose a failure faster. Existing integration tests are the first comparison. Earlier controlled Git and oasdiff comparisons are recorded in chapter 7. No general head-to-head advantage has been established.

**Status.** This update is documentation only. [RC.1](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.1-rc.1) was published separately. The branch stages 0.3.1 for validation. Native platform checks and stable approval remain open. The stable demo uses v0.3.0. This is a strategy and research record. No outreach, campaign, pricing, paid service or publication is authorized by this plan. The star milestones are aspirations. Adoption targets and interview counts are proposed decisions, not observed results.

## Contents

- [1. Product vision and audience](#1-product-vision-and-audience)
- [2. Competitive landscape](#2-competitive-landscape)
- [3. Differentiation and evidence](#3-differentiation-and-evidence)
- [4. Marketing strategy and editorial plan](#4-marketing-strategy-and-editorial-plan)
- [5. Growth plan](#5-growth-plan)
- [6. Launch playbook](#6-launch-playbook)
- [7. Independent comparison protocol](#7-independent-comparison-protocol)
- [8. Measurement and decisions](#8-measurement-and-decisions)

## 1. Product vision and audience

**Git says your branches merge cleanly. MergeProof checks whether they still work together.**

Start with a question a reviewer can answer in under a minute. If a price changes on one branch and a payment limit changes on another, which version breaks checkout? Make the explanation useful even to a developer who never installs the tool.

### Who should try it first

| Priority and user | Moment of need | What to show | Evidence of value |
| --- | --- | --- | --- |
| 1. Maintainer of a JS or TypeScript service | Two small PRs touch different files in a checkout flow | Four values, source locations, a safe comparison and a repair | They can decide which pair to investigate and repeat the check on another change |
| 2. Python backend maintainer | A consumer and provider evolve in parallel | A removed argument, unchanged caller or migration dependency plus explicit analysis gaps | They verify a real failure or identify a false alarm |
| 3. Developer using several agents | Before combining worktrees | A reproducible comparison of two committed refs today | They request another comparison and describe where pairwise review breaks down |
| 4. Platform engineering lead | Deciding whether to add a CI check | Offline report, supported scopes, error handling and comparison with their existing tests | A voluntary shadow trial with adjudicated outcomes |

The first audience is a hypothesis. Interview five maintainers across at least three independent projects before narrowing it further. Ask about the last missed integration bug, how it was found, what tests ran, what evidence would change their decision and what data must stay local. Ask them to demonstrate a workflow with synthetic inputs. Do not request private code.

### Delivery boundaries

- Today, demonstrate the published 0.3.0 CLI with an isolated example. Link the [stable release](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.0). Use the RC only for explicitly labeled prerelease evaluations.
- After stabilization, prioritize useful verdicts, scope disclosure and evidence in alpha.1. Build rule discovery and dependency coverage in alpha.2–3. Keep worktree monitoring, higher-order matrices, broader repair automation and caching labeled planned through alpha.4–6.
- During beta, measure developer experience, held-out accuracy and external adoption. Use the two release candidates for freeze and independent verification. Announce each capability only after its own verification. Follow the [delivery checklist](https://github.com/Moeeryani/mergeproof/blob/feature/v0.3.1/docs/releases/v0.4.0.md).

### Sustainability hypothesis

Preserve the existing MIT-licensed code, local use and reproducible evidence. Start with voluntary sponsorship or paid support if maintainers ask. Explore managed policies, fleet reporting or private deployment assistance only after interviewing ten repeat users after stable and finding at least three with a recurring operational need and two willing to pilot. Estimate support hours, infrastructure, privacy review and willingness to pay first. No pricing, hosted service, licensing change or enterprise commitment is approved. If the need is weak, keep documentation and community support the priority.

## 2. Competitive landscape

Research snapshot, 16 December 2026. I searched public GitHub repositories for “semantic merge conflict detection”, “semantic conflicts parallel agents” and “higher order merge conflicts”, then checked project READMEs, official documentation and academic work. The sample favors English-language public projects. It is a shortlist, not a market census. Descriptions below report documented intent. This documentation review ran no competitor software and excludes vendor performance figures. Chapter 7 summarizes earlier repository experiments separately.

### Closest alternatives

The links preserve the exact README revisions reviewed. Each proposed comparison is an open question. Multiple projects already describe catching problems after a clean Git merge.

| Project | Documented workflow | Fair comparison to run |
| --- | --- | --- |
| [crosswire](https://github.com/lenoir-dev/crosswire/blob/77b00e20ff9c1ffe2480a4ad3f8be743d7b5ae60/README.md) | Python branch comparisons, statically resolved calls, migrations and explicit coverage gaps. Its alpha README identifies the limits of its validation data. | Can both tools locate a changed signature and abstain on a dynamic call? Include a safe rename. |
| [DriftWatch](https://github.com/Vignesh-P-C/DriftWatch/blob/9dec70f9ee61f29db3efdb47470064ed2e370c13/README.md) | Cross-worktree usage analysis and feedback to parallel coding agents | Measure when a developer first receives a useful warning, including before commit. Separate this from committed-ref review. |
| [SEMLock](https://github.com/zaydmulani09/semlock/blob/12edd7083f337eef425d8defbb3d9c2fde37c515/README.md) | Deterministic local comparison of concurrent changes. The pinned README describes pre-alpha status and no benchmark results. | Verify which examples run at the pinned revision before scoring any feature. |
| [conflict-check](https://github.com/Cipher-08/conflict-check/blob/04e8f04864daea3fb1f59e1be017effa48dccaa4/README.md) | Cross-file checks and N-way support for parallel worktrees | Compare a three-branch case where every pair passes. Mark unsupported combinations explicitly. |
| [Crossfire](https://github.com/californiaAlmonds/crossfire/blob/5073e0213f256efb545be3b55d4927c12a5937b5/README.md) | Worktree checks for contract breaks, migration clashes, ports and textual conflicts | Pair a migration collision with a harmless duplicate number in a distinct namespace. |
| [merge-semantics](https://github.com/shouvikkkk/merge-semantics/blob/b883e7211c39b803ead9dbf528497cc2428559a3/README.md) | Post-merge checking for parallel coding agents | Supply the same recorded result and compare its explanation with a pre-merge prediction. |
| [git-regress](https://github.com/TonyStef/git-regress/blob/0a578c4aaa11b50273f50dfcbfd1b8f35c2551af/README.md) | Tree-sitter symbol tracking across merged JavaScript and TypeScript PRs | Remove a referenced symbol in a later PR, then repeat after migrating all consumers. |

### Alternatives already in a team's workflow

| Category and primary sources | What the developer gets | Implication for MergeProof |
| --- | --- | --- |
| [Git merge-tree](https://git-scm.com/docs/git-merge-tree), [Mergiraf](https://mergiraf.org/), [JDime](https://github.com/se-sic/jdime) | Git computes a merge without touching the working tree or index. Mergiraf uses syntax-aware heuristics. JDime describes syntactic Java merging. | Check each resulting tree separately. Resolving a textual conflict and satisfying a business rule are distinct measurements. |
| SemanticMerge | A [historical Pascal parser integration](https://github.com/andremussche/SemanticMergeDelphi) documents the product's parser ecosystem. Current official availability and support could not be verified. | Keep as historical context. Avoid the former product domain, which returned unrelated content. Exclude it from active rankings. |
| [GitHub merge queue](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue), [GitLab merged results](https://docs.gitlab.com/ci/pipelines/merged_results_pipelines/) | Required checks on queued changes or a temporary combined commit | A good integration test can already detect the checkout failure. Compare incremental value with and without that test. |
| [Mergify](https://docs.mergify.com/merge-queue/), [Graphite](https://graphite.com/docs/merge-queue) | Queue testing, batching or stack-aware rebasing | Test the same order and commit set. Ask whether an explanation helps someone diagnose a red build faster. |
| [CodeRabbit](https://docs.coderabbit.ai/), [Greptile](https://www.greptile.com/docs/introduction), [Qodo](https://docs.qodo.ai/), [Copilot code review](https://docs.github.com/en/copilot/concepts/agents/code-review) | PR review, risk signals, codebase context, standards and suggested fixes in varying combinations | Ask a reviewer to trace a specific failure across both parents. Record available context, settings and run variation. Avoid claims that AI reviewers cannot detect it. |
| [Semgrep](https://semgrep.dev/docs/semgrep-code/overview), [SonarQube](https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/pull-request-analysis/introduction), [CodeQL](https://codeql.github.com/docs/codeql-overview/about-codeql/) | Custom rules, new-code quality gates or queries over code databases | Compare defaults separately from authored rules and queries. Include the time to configure each approach. |
| [GitButler](https://docs.gitbutler.com/), [Git worktree](https://git-scm.com/docs/git-worktree) | Parallel branch workflows and separate checkouts | Show the review step when independent work meets. Treat these as potential companions. |
| [Pact](https://docs.pact.io/), [oasdiff](https://www.oasdiff.com/) | Consumer/provider contract testing and OpenAPI change review | Give specialists a documented API break. Separately measure changes in business values that preserve the schema. |

### Research precedent and decision

[Verified Three-Way Program Merge](https://www.microsoft.com/en-us/research/publication/verified-three-way-program-merge/) presents SafeMerge and an evaluation on 52 real merges. Formal semantic conflict freedom has a research history. A MergeProof heuristic or successful demo does not establish that property.

Prioritize crosswire for overlap in Python evidence, DriftWatch and conflict-check for agent workflows, and a well-tested merged-result pipeline as the baseline buyers may already own. Revisit every quarter and before public comparisons. Record the date, version, source, workflow, any contradictory evidence and maintainer corrections. Mark missing evidence unknown. Never infer market share from GitHub search position.

## 3. Differentiation and evidence

**Lead with the numbers.** A developer can check the diagnosis before deciding whether to trust the tool.

| Snapshot | Charge | Provider limit | Charge ≤ limit |
| --- | ---: | ---: | --- |
| Common ancestor | 100 | 108 | Pass |
| Target | 106 | 108 | Pass |
| Incoming branch | 100 | 102 | Pass |
| Combined tree | 106 | 102 | Fails by 4 |

The two edits touch different files. The combination alone violates the illustrated constraint. Restoring the limit to 108 is one possible simulated repair. A product owner still decides which value is intended. A safe comparison keeps the charge at 102 with a limit of 102.

Try the published example with Node 20+ and Git 2.38+ in a disposable directory.

```sh
npx --yes @moeeryani/mergeproof@0.3.0 demo --html checkout.html
```

Open the local report. Ask the reader which change created the failure, whether each parent passed, and which boundary case belongs in a regression test. The first npm download needs registry access. The generated report can be read locally. A suggested relationship calls for review. An explicit policy and a runtime reproduction provide different evidence.

### How to respond to objections

| A developer asks | Honest answer | Demonstration |
| --- | --- | --- |
| “Our queue runs CI. Why add this?” | If the existing suite catches the problem and explains it well, keep it. Evaluate whether the branch comparison shortens diagnosis or uncovers an untested rule. | Run the same checkout fixture with its test enabled and absent. |
| “Does every alert mean a bug?” | No. An inferred relationship can be coincidental. Look for the values, coverage gaps and a reproducible failure. | Show the safe boundary and one deliberately unrelated pair of constants. |
| “What if an agent already reviews my PR?” | Give both tools the same committed refs and compare whether a reviewer can reproduce the claim. | Ask a reviewer who has not seen the answer to identify the broken snapshot. |
| “Can I use this to auto-merge?” | A clean simulation cannot establish all application behavior. Start with advisory use and keep existing required tests. | Show an unsupported input and how the report discloses it. |

### Claims a reviewer can audit

- The [v0.3.0 baseline](https://github.com/Moeeryani/mergeproof/blob/bf073819e42ca2cdb9bdc010a051c614ea461b63/benchmark/review/README.md) recorded 1,943 REVIEW outcomes. **1,922 had no findings** and 21 had findings. Counting reviews as bugs would inflate the result.
- The [beta.2 study](https://github.com/Moeeryani/mergeproof/blob/bf073819e42ca2cdb9bdc010a051c614ea461b63/benchmark/review/beta2/README.md) verified 2,000 recorded trees in 108 repositories. It recorded 1,999 reviews, 23 with findings, and one block. Thirty formerly incomplete cases retain scope caveats. Reconstructing a tree measures replay fidelity.
- Publish a source, version, denominator and limitation beside each statistic. Keep synthetic cases, historical observations and independently confirmed failures in separate tables. Avoid “first”, “only”, “best”, universal safety and defect-prevention percentages without comparable independent evidence.

## 4. Marketing strategy and editorial plan

The first campaign should earn a single action. Get a maintainer to reproduce the checkout example and explain the failure in their own words. The next request is a sanitized example from their project or a safe case that generated noise.

### Copy ready for review

**Homepage headline** · Git merged it. Will checkout still work?

**Supporting copy** · One branch raises a charge to 106. Another lowers the payment limit to 102. Both pass alone. Compare the four snapshots and see where checkout breaks.

**Primary action** · Try the checkout demo. **Secondary action** · Inspect the evidence.

**GitHub description** · Investigate clean Git merges that break behavior. Compare the base, both branches and the combined result with a local CLI and agent skill.

**Arabic introduction** · نجح الدمج في Git، فهل ستنجح عملية الدفع؟ رفع فرع المبلغ إلى 106 وخفّض فرع آخر الحد إلى 102. جرّب المثال محليًا وقارن النتائج في الحالات الأربع.

### Distribution decisions

| Channel | Audience and asset | Next action | Signal to keep investing |
| --- | --- | --- | --- |
| GitHub and npm | Maintainers scanning the README. Show the command, four-row table, prerequisites and a failure GIF above technical detail. | Open the report | Unassisted completions and fewer installation questions |
| Search and DEV Community | Developers debugging a failed integration. Publish a reproducible incident with the fix and counterexample. | Try the boundary case | Voluntary reproductions cited in issues |
| Show HN and relevant Reddit communities | Technical skeptics. Lead with a working demo and the empty-review finding. | Challenge the method with a safe or missed case | Distinct actionable examples and substantive technical criticism |
| Agent and editor communities | Developers using worktrees. Demonstrate two committed branches with the current CLI. | Compare the tool with their usual workflow | Repeat use on a second pair of branches |
| Platform teams and maintainers | A short permissioned case study plus an advisory-only integration guide | Propose a time-boxed trial | A second review and explicit feedback on noise |
| Product Hunt and short video | Developers who prefer visual walkthroughs. Use a captioned 45-second demo after onboarding is proven. | Reproduce the example | Successful trials attributed voluntarily to this source |

Use the [existing launch assets](https://github.com/Moeeryani/mergeproof/blob/feature/v0.3.1/docs/launch.md) and [case template](https://github.com/Moeeryani/mergeproof/blob/feature/v0.3.1/.github/ISSUE_TEMPLATE/case.md). Check live availability before mentioning GitHub Marketplace, Open VSX, VS Code Marketplace, Homebrew, GHCR or any hosted playground. These are distribution plans.

### Search and content calendar

Publish one canonical English page per question, with an Arabic counterpart when reviewed by a fluent speaker. Use descriptive titles, a text equivalent for each animation, exact commands, expected output, limitations and links back to the demo and case form. Preserve version-specific examples. Use canonical links for syndicated copies. Do not generate keyword variants of the same article.

| Week after launch approval | Search question or title | Artifact |
| --- | --- | --- |
| 1 | Why did my Git merge succeed but checkout fail? | The 106/102 walkthrough with a safe boundary |
| 2 | What is a semantic merge conflict? | Compare a text conflict, a broken invariant and an unrelated edit |
| 3 | Can a merge queue catch cross-branch bugs? | Same pair with and without an integration test |
| 4 | What did 2,000 historical Git merges actually show? | Reproduction instructions, denominator table and empty reviews |
| 5 | How do I review changes from two coding agents? | Committed worktrees, renamed caller and an explicit blind spot |
| 6 | When should I use contract testing instead? | Schema break versus value-only drift, with specialist tool links |

After six weeks, update the two articles producing the most verified reproductions. If visits increase without successful trials, observe three developers before buying reach. If trials succeed without return use, interview users about the second task. Keep a corrections log and remove outdated claims after a release.

## 5. Growth plan

Stars are milestones for visibility. The primary outcome is a maintainer who returns to check another real merge. No deadline or star count is guaranteed. Establish the actual baseline on the day outreach is authorized.

### First 90 days from approval

| Period | Proposed owner and work | Decision |
| --- | --- | --- |
| Days 1–7 | Maintainer observes five independent installations without coaching. Time each attempt and record the first point of confusion. | If fewer than four finish within five minutes, prioritize the top obstacle and repeat with a fresh group. |
| Days 8–14 | Community lead invites one safe and one failing synthetic case per volunteer. Research lead separates them by project before any tuning. | If submissions contain sensitive data, pause intake and revise the example form. |
| Days 15–21 | Author writes one permissioned walkthrough, including a false alarm or miss. A separate reviewer independently reproduces it. | Hold publication until the reviewer agrees on expected behavior and scope. |
| Days 22–30 | Publish category-level outcomes when authorized. Review recurring reports and request second-use feedback. | Bring the top two documented issues to the engineering backlog for later approval. |
| Days 31–60 | Run two small advisory pilots with different project types. Publish one comparison and one bilingual tutorial. | Expand the channel with the best repeat use per maintainer hour, retaining raw counts. |
| Days 61–90 | Invite three external maintainers to reproduce the benchmark method. Review adoption, support workload and optional sponsorship demand. | Continue, narrow the audience or pause outreach based on results. Publish a short retrospective. |

### Visibility milestones and adoption checks

These are proposed decision thresholds. If stars arrive sooner, complete the adoption work before expanding a campaign.

| Milestone | Main work | Independent adoption signal |
| --- | --- | --- |
| 100 | Improve the first five minutes, create a good-first-issue list and publish the safe comparison | Four of five people complete the demo and two run second audits on different refs |
| 1,000 | Release a reproducible study and three permissioned case studies. Invite ecosystem maintainers to review the method. | Ten repeat projects over four weeks and three accepted external reproductions |
| 5,000 | Train additional triagers, translate high-value guides and invite external benchmark replications | Thirty returning projects, five outside contributors and independent reproductions in three ecosystems |
| 10,000 | Establish a public maintenance calendar, contributor recognition, quarterly audits and a sustainable support model | One hundred returning projects, two non-author reviewers and median response within three days |

### Sustainable community operations

Start with a proposed six volunteer hours per week and zero paid acquisition. Allocate two hours to triage, two to one reusable asset, one to interviews and one to measurement. Roles can overlap. Someone independent should verify public accuracy claims. Seek a separate budget decision before paid campaigns.

After authorization, use GitHub Discussions for questions, issues for reproducible failures and private reporting for sensitive material. Tag reviewed contributions by detector, outcome and ecosystem. Offer a minimal fixture, documentation correction or safe control as a first contribution. Credit contributors only with permission. Follow [GitHub's labeling guidance](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/encouraging-helpful-contributions-to-your-project-with-labels).

Run a weekly public triage summary when there is enough volume. Pause new promotion if more than five actionable reports remain unacknowledged for seven days. Never buy stars, exchange votes, post unsolicited bulk messages or condition support on public endorsements.

## 6. Launch playbook

**Planning only.** This document gives no permission to publish a release, contact developers, post to communities, enable telemetry or spend money. Day zero means an approved public launch of the verified v0.4 stable build. If a gate fails, move the date.

### Before launch

- **T−21 to T−14 days** · Product owner chooses a published version. Evidence reviewer checks each claim and limitation against its tagged source. Recruit the first five testers only with approval. Prepare a known-safe comparison and a failed-install recovery path.
- **T−7 days** · Verify the public installation, command, HTML report, captions, mobile layout and Arabic copy. Test every link without privileged access. Redact usernames, paths, tokens and internal repositories from screenshots. Verify permissions for all contributed examples.
- **T−48 hours** · Record the baseline, name the person covering support and the person who can pause the launch. Check channel rules again. Prepare a short limitations FAQ. Verify that the tag, npm package, docs and binary version agree.
- **T−1 hour** · Owner explicitly approves the channels and copy. Hold for a broken demo, exposed private data, inaccurate result, inaccessible artifact or lack of support coverage.

### Launch sequence

1. Publish the approved GitHub release notes and landing page only after distribution verification. Put the demo command next to a text explanation and a link to known limitations.
2. Lead with one technical community. Follow [Show HN guidelines](https://news.ycombinator.com/showhn.html) and link directly to something people can try. Keep the author available for two hours. Do not coordinate votes.
3. After 24 hours, summarize objections and correct facts. Tailor a DEV tutorial or a permitted subreddit discussion to a specific technical question. Disclose authorship and respect each community's self-promotion rules.
4. After 72 hours, decide whether to run the next channel. Save Product Hunt for a polished, independently tested onboarding path. Keep comparisons and unsupported cases visible.
5. At days 7 and 28, publish a correction and adoption summary if authorized. Ask for one concrete improvement. Follow up only with people who opted in.

### Drafts for owner review

**Show HN title** · Show HN: MergeProof – inspect a clean Git merge that breaks checkout

**Author comment** · I built a local tool to compare both branches with their common ancestor and combined result. In this example, one branch raises the charge to 106 and the other lowers a limit to 102. Both pass alone. Try the example and tell me what your existing tests would catch. In our stable historical replay, 1,922 reviews had no findings, so reducing review noise is a priority.

**Community question** · How do you test interactions between two PRs that touch different files? I maintain MergeProof. Here is a small checkout example and a safe control. I would like to know which evidence you would need before acting on a warning.

**Voluntary pilot invitation** · Would you try a five-minute local example and describe where you got stuck? No repository access or private code is needed. We will ask separately before quoting you or publishing an example.

**45-second storyboard** · 0–6s show the clean merge. 6–16s show 106/108 and 100/102. 16–26s reveal 106/102. 26–36s restore 108 and rerun the simulated check. 36–45s show the exact public command and a caveat about inferred rules. Add captions and a transcript.

### Response guide

For a false alarm, request a minimal safe example, acknowledge uncertainty and track it separately from confirmed failures. For a missed bug, request the failing assertion and fixed revision. For a security disclosure, stop public debugging and follow the [security policy](https://github.com/Moeeryani/mergeproof/blob/feature/v0.3.1/SECURITY.md). For a broken install, pause scheduled posts, label the affected version and direct users to the last verified stable release. Resume only after independent reproduction of the fix and owner approval.

## 7. Independent comparison protocol

### Existing controlled evidence

The [prior study and reproduction commands](https://github.com/Moeeryani/mergeproof/blob/5e6347d9a926421dcd75695ec56c4be84dfec9a9/COMPETITIVE_BENCHMARKS.md) report two small Linux experiments. These observations predate this marketing review.

| Fixture | Observation | Interpretation |
| --- | --- | --- |
| Declared checkout rule | Git merged both cases. MergeProof blocked 106/102 and returned REVIEW with zero findings for 186/187. | The arithmetic oracle confirmed the violation and the repair. The policy was supplied in advance. |
| Remove POST /pay without deprecation | RC.1 reported route removal. oasdiff 1.45.0 identified removal without deprecation. Both gave zero findings on the description-only control. | The source branch already removed the route. This measures a structural change and gives no speed or superiority result. |

### Proposed extension

The question is whether a reviewer can correctly identify a combined failure, locate it and choose a safe next step sooner than with their existing workflow.

### Pre-register matched tasks

| Task | Positive case | Negative or boundary control | Reference and comparison |
| --- | --- | --- | --- |
| Value constraint | Charge 106, limit 102 | Charge 102, limit 102 | Independent checkout test. Compare a merged-result pipeline with and without that test. |
| Python API | One branch removes an argument used by the other | Caller updated or still valid through a default | Runtime call and signature binding. Compare crosswire. |
| TypeScript symbols | A new caller uses an export removed elsewhere | Public alias remains valid | Compiler and consumer tests. Compare a PR reviewer and git-regress at its supported stage. |
| Schema | Required response field disappears | Optional additive field allowed by the contract | Consumer contract replay. Compare Pact and oasdiff where an OpenAPI spec exists. |
| Worktrees | Shared dependency breaks a parallel edit | Independent edits in similar paths | Build and focused tests. Compare DriftWatch and Crossfire with identical workspace state. |
| Higher-order interaction | Three branches each add 4 units against a combined capacity of 10 | Every pair totals 8. A second three-way case has capacity 12. | Independently enumerate subsets. Compare conflict-check and future matrix support. |
| Text resolution | Two edits overlap and resolution changes behavior | Alternative resolution preserves behavior | Compare Git and a syntax-aware merger on supported files. Evaluate each resulting tree with the same test. |

### Procedure

1. Freeze project IDs, revisions, scope, exclusions, allowed configuration time and scoring before tuning. Keep forks and related versions in one split. Reserve unseen projects. Obtain redistribution permission or publish synthetic reductions.
2. Record the common ancestor, both parents, candidate and recorded resolution separately. Reproduce the same failure identity with an external assertion. A confirmed combined-only failure requires passing parents and base plus a failing candidate. Check a known repair where possible. Keep pre-existing, branch-specific, unresolved and unlabelled cases separate.
3. Compare each tool on supported inputs with documented defaults, then in a separate configured track with the same time budget. Give each the same information. Disclose paid features, network access, versions, rules and prompts. Use only public or authorized synthetic data. Do not upload private repositories.
4. Run locally in isolation with recorded hardware and cold and warm timings. Run deterministic checks three times cold and warm and stochastic ones at least five times. Publish variability. For hosted services record the date and observed configuration. Keep unavailable or unsupported tasks in the coverage table.
5. Blind two reviewers to tool identity where feasible. Require a matching cause and location for a true detection. Resolve disagreement with an independent reviewer or leave the case unscored. A generic review prompt gets no detection credit. Record abstentions on supported positives as misses for end-to-end recall.
6. Publish per-task confusion counts, coverage, sample sizes, confidence intervals, false blocks, setup time, p50 and p95 latency, peak memory and reviewer time to a correct diagnosis. Cluster uncertainty by project. Show which defects the existing CI caught and which additional ones a tool found. Avoid a single ranking across different jobs.

**Minimum row** · Case ID, project family, split, source SHAs, merge method, label source, repair, tool/version, mode, scope, outcome, rule and location, repetitions, runtime, memory, reviewer decision, reason for exclusion and reproduction link.

The [proposed beta.2 targets](https://github.com/Moeeryani/mergeproof/blob/feature/v0.3.1/BENCHMARKS.md) include 250+ repositories, 10,000+ historical attempts, at least 98% blocking precision, 85% advisory precision, 90% recall on supported labeled cases and at most 0.5% false blocks on verified safe merges. These are goals. Publish denominators, misses and uncertainty even if a goal is missed. Before stating a comparative advantage, invite a knowledgeable reviewer to reproduce the result and allow corrections.

## 8. Measurement and decisions

**Primary measure** · Number of distinct consenting projects that used MergeProof on a second real comparison within 28 days of their first. Count a new pair of revisions once. Exclude demos, automatic retries and repeated runs of the same pair. This is a lower bound based on voluntary reports.

| Metric | Definition and source | Decision |
| --- | --- | --- |
| Reach | Weekly unique GitHub visitors, referring sites, new stars net of removals and npm downloads shown separately | Identify topics that attract the intended audience. Downloads include automation. |
| Demo completion | Observed participants who generate a report and correctly identify the failed snapshot within five minutes divided by all observed attempts | Report counts and median time. Investigate OS-specific friction before expanding outreach. |
| Activation | Enrolled projects reporting a real review decision within seven days divided by projects with seven days elapsed | If activation is strong and real use is weak, improve the transition from demo to repository. |
| Week-four retention | Activated projects reviewing a second pair on days 22–28 divided by activated projects eligible for follow-up | Report separately from repeat use at any time in the window. |
| 28-day repeat rate | Projects reporting a second distinct comparison divided by opted-in first-use projects whose full window has elapsed | Show missing follow-ups separately. Do not treat missing responses as confirmed abandonment. |
| Actionability | Adjudicated alerts that prompted a confirmed fix, added test or explicit policy decision divided by adjudicated alerts | Separate each action type. Keep unreviewed cases visible. |
| False blocks | Independently verified safe cases incorrectly blocked divided by all verified safe cases | Hold blocking recommendations when evidence is inadequate. Investigate every reported false block. |
| Community health | Median time to first human response, backlog over seven days, external contributors and independent replications | Cap outreach where support demand exceeds capacity. |
| Channel efficiency | Voluntarily attributed returning projects per hour spent on a channel | Compare cohorts with equal follow-up windows. Record unknown attribution. |

### Collection and privacy

Capture [GitHub traffic](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository) weekly because the view covers a rolling 14-day window. Keep daily counts or non-overlapping periods. Never sum overlapping unique visitor totals. Record npm version mix when available. Do not divide stars by visitors and label it a conversion rate without linked cohorts.

Use a voluntary survey or pilot log with a random project code, week, channel, operating system, version, outcome and optional second-use date. Explain purpose and deletion options before collection. Exclude source code, raw diffs, usernames, credentials and private URLs. Proposed retention is 90 days for pilot records, then retain aggregates only. Suppress public cells under five projects. Collect no silent CLI telemetry.

### Weekly review template

| Week and build | Channel and hours | Attempts / activated | First real uses | Returning / eligible | Missing follow-ups | Confirmed issues / false alarms | Next decision and owner |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pending approval | — | — | — | — | — | — | Establish baseline |

**Worked example, fictional** · Of 12 opted-in projects with complete 28-day windows, five confirm a repeat use, four report none and three do not reply. Report 5/12 confirmed returns, 3/12 unknown and 5/9 among respondents. State the response bias. No current adoption data is implied.

### Experiments in priority order

1. Compare the checkout-first headline with a general merge-audit description. Alternate order across ten volunteers. Record whether they can explain the failure without help. Use the result to design a larger test.
2. Compare a command-first quickstart with a GIF-first walkthrough. Keep version, audience and task fixed. Measure observed completion and elapsed time. Retain accessible text in both.
3. Compare a request for any feedback with a request for a minimal failing and safe pair. Measure valid paired submissions per invitation and triage effort. Stop if volunteers share sensitive material.
4. Review monthly. For every experiment record the hypothesis, allocation, denominator, outcome, uncertainty and decision. Treat small pilots as exploratory. Pause promotion if users mistake generic reviews for confirmed defects.

# MergeProof agent handover · 19 December 2026

**[RC.1 GitHub prerelease](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.1-rc.1) published at 678f4c0 and verified on [npm rc](https://www.npmjs.com/package/@moeeryani/mergeproof/v/0.3.1-rc.1).** The owner approved deferring native Windows and macOS validation for this candidate only. Complete those checks before stable. Keep main and npm latest unchanged until explicit stable approval.

## Current development

**RC.2 cross-file identity fix · Hold publication.** The [identity report](benchmark/accuracy/identity/README.md) covers the [revised detector](https://github.com/Moeeryani/mergeproof/commit/379669acd98b43328377e99d4e14eb9937c45e7c) on `feature/v0.4.0`. Keep all testing local. Do not use GitHub Actions, publish, tag, merge to main, contact testers or modify the v0.3.1 branch. Use `[skip ci]` on development commits.

- Node 20, 22, 24 and 26 each passed 327 local tests and 13 Docker cases, plus offline install, upgrade and SARIF checks. Use a host that reaps Docker helpers. See [the verification notes](benchmark/accuracy/identity/README.md#candidate-verification) for the rootless host limitation and guest checks.
- Two builds matched SHA-256 `e74e66a24f7d54a7d9f3079c0cb79ffa048bc3aa4a1124c46aa003f637b976ea`. The [prior advisory report](docs/verification/v0.4.0-rc.2-advisories.md) refers to a different archive with the same version. The installed audit and scan passed at 7fe6b71 against main at 7b43f7c with 182 parsed inputs and no findings or gaps. Repeat [the comparison](TESTING.md#rc2) after either revision changes.
- Distinct stable SKUs now exclude unrelated cross-file stock comparisons. Check [the exact limits](docs/discovery.md#product-identity-and-suppressions) and recheck suppressions. Different service names can still describe a caller and provider. On the [44 development trees](docs/verification/v0.4.0-rc.2-accuracy.md), inferred false warnings fell from eight to four with all eight true warnings retained. The [original 80 cases](benchmark/mergeproof-bench/README.md) stayed unchanged.
- The [pagination reference](benchmark/accuracy/reserve/README.md) and stock projections have been scored. Treat both as seen. All three pagination rejection warnings survived suppression reuse. Four over-limit requests accepted by their servers still received warnings. These are projected cases, separate from production merge regressions.
- The [follow-up review](benchmark/accuracy/review/README.md) used the same installed package and matched all 60 product comparisons across 30 authored merges. Eight supported identifier changes prevented suppression reuse. Four changes outside the supported range let an old suppression hide a warning. Inspect raw findings when identifiers change.
- Four of five JavaScript runtime failures in the new fixtures passed static review. All four involved function calls with no retained comparison. Node 20, 22, 24 and 26 agreed. Keep the safe computed and shadowed examples as controls.

### Resume here

Keep the [freeze](docs/releases/v0.4.0-freeze.md). Obtain a second review of SKU exclusions and changed suppression identities. The automated checks leave this gate open. Keep the [14 new pagination labels from six projects](benchmark/accuracy/review/README.md#reserved-pagination-evidence) unscored and out of development. Pin a candidate and evaluation protocol before using them. Reserve separate independent evidence for any other targeted behavior before detector changes. Capped responses, unrelated limits without identifiers and computed guards remain unresolved. The largest performance fixture still has partial coverage.

Review the [remaining gates](docs/releases/v0.4.0.md#rc2--independent-verification). Native Windows and macOS checks, external developer feedback and independent production labels remain outstanding. Preserve the 0.3.1 release sequence. Refresh [runner advisories](TESTING.md#alpine-runner-advisories), package evidence and revision-specific verification before a separately authorized release.

[RC.1 local verification](docs/verification/v0.4.0-rc.1.md) covers the previous package at 6638287. Its image IDs predate the RC.2 updates.

[Beta.3 local validation](docs/verification/v0.4.0-beta.3.md) covers 0801f45 and b9616c1. Use the [portable check](TESTING.md#beta3) with reviewed archives and the [voluntary session guide](docs/beta.md). Native Windows and macOS and actual developer sessions carried forward to RC.1. No participants have been contacted. Obtain owner approval before outreach or publishing. Keep tests local.

[Beta.2 verification](docs/verification/v0.4.0-beta.2.md) covers d1d3b75. Run `npm run benchmark:verify` and follow the [reproduction guide](benchmark/mergeproof-bench/README.md). The dashboard remains local. Preserve the four false warnings, four unsupported misses and two unresolved self-scan rules in the record. Use fresh holdouts for detector changes. [Beta.3, external validation](docs/releases/v0.4.0.md#beta3--external-validation) has outstanding external checks. External outreach and publication require owner approval. Keep the publication gates below.

[Beta.1 verification](docs/verification/v0.4.0-beta.1.md) covers 774a11f and the editor compatibility fix at d9a27ca. Try `node skills/mergeproof/scripts/cli.mjs setup --brief`. Follow the [offline export instructions](TESTING.md#beta1) and [integration notes](integrations/DISTRIBUTION.md). GitHub writes were mocked locally. No listings, hosted jobs or live PR writes were performed.

[Alpha.6 verification](docs/verification/v0.4.0-alpha.6.md) covers implementation 0500ebe. Use `npm run benchmark:performance` and follow the [incremental scan guide](docs/guide.md#incremental-scans-and-resource-limits). Retain the resource and coverage caveats, including omissions on the largest fixture. Keep testing local and keep all external posting, releases and Marketplace distribution opt-in. Nothing has been published from this branch.

[Alpha.5 verification](docs/verification/v0.4.0-alpha.5.md) covers implementation ed9fe83. Run `npm run demo:repair` and review [supported repairs and opt-ins](docs/guide.md#repair-previews-and-regression-tests). Keep execution and model sharing separate.

[Alpha.4 verification](docs/verification/v0.4.0-alpha.4.md) covers implementation 261d203. Run `npm run demo:parallel` and follow the [merge planning guide](docs/guide.md#parallel-changes-and-merge-order).

[Alpha.3 verification](docs/verification/v0.4.0-alpha.3.md) covers implementation 9621b5a. Run `npm run demo:impact -- example.html` and follow the [impact explorer guide](docs/guide.md#semantic-dependency-graph). The graph is opt-in via `graph`, `--dot` or `--impact` and included in planning commands.

**Earlier development** · [Alpha.2](docs/verification/v0.4.0-alpha.2.md) is implemented at 1173030. Try `node skills/mergeproof/scripts/cli.mjs demo --evidence --counterexamples`. Review the [supported constraints](docs/contracts.md#business-rules-in-040-alpha2) and keep numeric evidence private. Keep development separate from publication.

The owner requested no further GitHub Actions testing. Use local suites and independent native Windows and macOS machines when available. Skip Actions on development pushes with `[skip ci]`. The earlier workflow references below are historical.

The owner started v0.4.0-alpha.1 on **feature/v0.4.0** from 5e6347d. Read the [alpha verification](docs/verification/v0.4.0-alpha.1.md), [verdict guide](docs/guide.md#evidence-mode) and [replay](benchmark/review/alpha1/README.md). Try `node skills/mergeproof/scripts/cli.mjs demo --evidence --json`. Use `--block-on-review` for the strict policy. Legacy behavior remains the default.

Development can proceed independently of [v0.3.1 stable readiness](docs/verification/v0.3.1.md). Keep feature/v0.3.1 isolated. Native checks and stable approval remain open. Reconcile any eventual 0.3.1 fixes on this branch and rerun affected evidence before alpha publication. The alpha package and tag are unpublished.

## Product and launch strategy

> Git says your branches merge cleanly. MergeProof checks whether they still work together.

- [Product vision and sustainability](PRODUCT_VISION.md), [competitor matrix and sources](COMPETITORS.md), [differentiation](DIFFERENTIATION.md)
- [Marketing and search strategy](MARKETING_STRATEGY.md), [growth milestones](GROWTH_PLAN.md), [launch playbook](LAUNCH_PLAYBOOK.md) and [bilingual kit](docs/launch.md)
- [Competitive benchmark protocol](COMPETITIVE_BENCHMARKS.md) and [success metrics](SUCCESS_METRICS.md)

Growth milestones and commercial experiments are proposals. Preserve the release sequence and request authorization before external submissions.

## Where to start

| Document | Purpose |
| --- | --- |
| [Master release plan](RELEASE_PLAN.md) | Sequence and milestone tracking |
| [v0.3.1 stabilization](docs/releases/v0.3.1.md) | Current stage and outstanding release checks |
| [Complete v0.4.0 roadmap](docs/releases/v0.4.0.md) | Six alphas, three betas, two RCs and stable |
| [Release checklist](RELEASE_CHECKLIST.md) | Required evidence, limitations, packaging and rollback |
| [Benchmark targets](BENCHMARKS.md) | Evaluation goals and measurement boundaries |
| [RC verification](docs/verification/v0.3.1-rc.1.md) | Exact archive hashes, test counts and limitations |
| [Test guide](TESTING.md) · [Runtime guide](docs/runtime.md) | Local suites and isolated runtime checks |

The stabilization branch is **feature/v0.3.1** in Moeeryani/mergeproof. The stable fallback is v0.3.0 at 7b43f7c. The beta channel stays on 0.3.1-beta.2. Check the [publication record](docs/verification/v0.3.1-rc.1.md#publication) before taking any release action.

## v0.3.1 history

| Commit | Work |
| --- | --- |
| f5a7abf | Feature freeze, version metadata, platform-specific Python discovery, UTF-8 AST parsing, generated regression launchers, Node test discovery, six-job CI matrix and Python archive verifier |
| 3e99ef9 | First attempt at retrying temporary directory locks and execution of generated Python tests by path |
| 1dcf9d1 | VS Code resolves Windows Node and globally installed npm CLI paths without shell interpolation. Added editor tests |
| 7405cb1 | Shared cleanup helper covering locks before recursive removal, regression for persistent failure, portable hostile-filename fixture |
| a3430dc | Optional strict permission check for release archives. Original RC package input |

The stable build uses 149cc14. The archive is reproducible from Git. Scratch clones, dependency caches, local Wine prefixes, credentials and temporary binaries are excluded. The standalone skill lives in skills/mergeproof. Keep the CLI, report, audit, MCP and package versions aligned.

## RC.1 validation history

The [RC verification record](docs/verification/v0.3.1-rc.1.md#resumed-validation) supersedes the initial Linux and replay notes below. The [earlier six-job run](https://github.com/Moeeryani/mergeproof/actions/runs/49717926582) still could not start tests. Run the full matrix locally on the current candidate when native machines are available, repeat the native lock-sensitive and editor checks, and attach the evidence here. These checks remain mandatory for 0.3.1 stable. The installation and [archive regressions](TESTING.md#release-archive-regressions) are reproducible from the branch.

## Uncertainties at the original handoff

1. **Native platforms.** [GitHub Actions run 49713640551](https://github.com/Moeeryani/mergeproof/actions/runs/49713640551) could not start any job because GitHub reported a billing lock. The workflow targets Ubuntu, macOS and Windows with Node 20 and 24. The run predates later fixes. Use the current head when runners become available. Only the owner can address account billing. No billing settings were changed.
2. **Windows compatibility.** An early Wine run had 38 passes, 41 failures and 11 skips. Of the failures, 38 explicitly reported EBUSY. The other three involved the conflict exit code for a path containing spaces, the hostile draft filename and MCP inspection. The first retry implementation still allowed an intermittent MCP failure. The replacement retries the entire removal up to five times and propagates persistent failures. A focused Windows integration rerun passed three tests with two POSIX skips. The final Windows suite was interrupted after 48 reported cases, including one skip. Its remaining cases are unknown. Do not combine results from different revisions into a full pass.
3. **Coverage.** The 2,000-tree replay matched beta.2, with 1,999 REVIEW and one BLOCK. Only 23 REVIEW rows contained findings. REVIEW is a request for inspection, not a confirmed defect. The 52 former incomplete rows and three former unsupported histories are accounted for in [beta.2 evidence](benchmark/review/beta2/README.md). Thirty rows retain scope caveats. Preserve these disclosures. The replay predates the final cleanup changes.
4. **Packaging.** A private build umask produced 0600 files and a 0700 CLI. The corrected clean builds used umask 022 before checkout, producing 0644 files and a 0755 CLI. The final verifier requires HEAD followed by --release to check modes. Do not reuse an earlier build or assume an identical version string means identical bytes.

## Validation sequence

For 0.3.1 stabilization only, start from a fresh clone and check for newer work before editing. The following commands use a POSIX shell.

```sh
umask 022
git clone --branch feature/v0.3.1 https://github.com/Moeeryani/mergeproof.git
cd mergeproof
git status --short --branch
git log -7 --oneline
git diff --stat v0.3.1-beta.2..HEAD
git ls-remote origin refs/heads/main refs/tags/v0.3.1-rc.1 refs/tags/v0.3.1
npm view @moeeryani/mergeproof dist-tags --json
node skills/mergeproof/scripts/cli.mjs --version
node skills/mergeproof/scripts/cli.mjs demo
```

1. Prioritize native Windows. Run the focused tests below, then the full suite on both supported Node versions. Repeat on macOS and Linux. Record OS, Git, Node and Python versions, failed test names and skips. Exercise a path containing spaces, the installed npm shim, a global CLI in VS Code and the generated check before and after a repair. Verify exit code 2 for a text conflict and 3 for an actual inspection error. Check that audit and graph work in one MCP session. Repeat the lock-sensitive checks to expose intermittent failures.
2. Run the additional Docker suites using the reviewed images and environment settings in the runtime guide. Plain npm test skips these unless enabled. Recheck the SDK, editor and standalone skill whenever their launch paths change.
3. Compare benchmarks to the pinned results. Follow [replay instructions](benchmark/review/beta2/README.md#reproduce) with complete bare clones and a fresh output directory. Compare candidate.jsonl, stats.json, oracle.json and score.json against the committed beta.2 data. Investigate every difference. Keep independent labels separate from predictions. Avoid executing code from historical repositories.
4. Rebuild twice from independent checkouts of the same candidate. Use the [stable verification record](docs/verification/v0.3.1.md) for the expected hashes on unchanged inputs. Install the exact tarball into empty directories and over 0.3.0, beta.2 and RC.1. Check the version, demo HTML, public audit API and deep imports. Repeat verification after every package change.

```sh
node --test tests/audit.test.mjs tests/discovery.test.mjs tests/integrations.test.mjs tests/semantic.test.mjs
npm test
npm run benchmark
npm run benchmark:controls
node benchmark/review/business.mjs
node benchmark/review/holdout.mjs
npm pack
python3 scripts/verify-package.py moeeryani-mergeproof-0.3.1.tgz HEAD --release
npm publish moeeryani-mergeproof-0.3.1.tgz --access public --dry-run
```

## Release decision

Record outstanding platform gaps and resolve failures before publication. Preserve the published GitHub tag. Leave npm rc on the published candidate. Stable publication requires separate owner approval and the verified stable archive. Use a fresh official npm web authorization if required. Never put tokens in Git or chat. Confirm the public package integrity, install it in a clean directory, verify the tag SHA and recheck latest and beta. If one service succeeds and the other fails, check both before retrying. Published npm versions are immutable.

Keep stable promotion separate. Retain 0.3.0 as the fallback. Alpha.3 is on the separate v0.4.0 feature branch. Preserve release order. Keep routine reviews separate from actionable failures. Preserve all planned stages and record evidence for any deferred work.

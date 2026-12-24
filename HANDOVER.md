# MergeProof agent handover

[v0.4.0](https://github.com/Moeeryani/mergeproof/releases/tag/v0.4.0) is stable on [npm](https://www.npmjs.com/package/@moeeryani/mergeproof/v/0.4.0) and GitHub. See the [distribution checks](docs/verification/v0.4.0.md) for tested commands and open validation work. Earlier publication holds below describe previous milestones.

## Historical notes

**[RC.1 GitHub prerelease](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.1-rc.1) published at 678f4c0 and verified on [npm rc](https://www.npmjs.com/package/@moeeryani/mergeproof/v/0.3.1-rc.1).** The owner approved deferring native Windows and macOS validation for this candidate only. Complete those checks before stable. Keep main and npm latest unchanged until explicit stable approval.

## Candidate history

**RC.7 on `feature/v0.4.0` · Hold publication.** [Source a262e6f](https://github.com/Moeeryani/mergeproof/commit/a262e6f198de67d5c84ddefb262f8c9090b4132d) · [Verification](docs/verification/v0.4.0-rc.7.md) · [Open gates](docs/releases/v0.4.0.md#rc7--caller-evidence-and-independent-validation). Use local checks only and mark commits `[skip ci]`. Preserve main, the v0.3.1 branch, npm tags and the release order. No Actions, distribution or outreach without separate authorization.

- The [RC.7 kit](docs/verification/rc.7/README.md) upgrades RC.6 to RC.7. Use `--rc7` for native build, tests and intake. The candidate SHA-256 is `e991794e000cffd462ce40406c7c8af02e72438c87454f66d49b31002bbcb78c`. Collect the full native Windows and macOS matrices and offline launcher results against those exact bytes. The Windows report applies only to RC.2.
- Read the [caller comparisons](benchmark/accuracy/rc7/README.md) and [scope assumptions](docs/discovery.md#rc7-pagination-checks). Preserve the four ambiguous cases. The 85% gate still returns 1 at 8/12 with 8/8 recall. The 4/4 scoped and 8/8 shared results require additional caller code. Obtain actual deployment evidence before reconsidering these cases. Keep the same scoring, visibility and labels. Review strict policies, suppressions and callers outside Git. Use a fresh rc.7-1 cache.
- Keep Eve and Laravel Query Builder blind. Only topology was sampled. Use the [private label procedure](benchmark/accuracy/rc7/INDEPENDENT.md) with an independent coordinator before any predictions. No independent production scores exist yet. Reserve additional disjoint histories for the full targets. Separately obtain [technical review](docs/verification/rc.7/review.md) and [voluntary developer sessions](docs/beta.md).
- The [Linux matrix](docs/verification/v0.4.0-rc.7.md#docker-and-totals) passed 1,520 tests including 52 Docker cases. The 18,589 earlier observations, 403 deep audits and 39 real merge comparisons matched. Keep temporary guest memory files on a sufficiently large executable filesystem and verify wrapper status separately.
- Follow [local verification](TESTING.md#rc7) on each new tip. Repeat the installed audit and scan against current main. Retain the default 12,000-module coverage gap, failed Docker attempts and [security limitations](docs/verification/rc.7/security.md). Recheck SecDB and the package feeds before release. Signed index matches do not establish advisory coverage.

## Earlier RC.6 evidence

**RC.6 on `feature/v0.4.0` · Hold publication.** [Package source 51e9e31](https://github.com/Moeeryani/mergeproof/commit/51e9e3125b1a5d0baa1f29aafdfeb1a7d4d25eeb) · [Local verification](docs/verification/v0.4.0-rc.6.md) · [Remaining gates](docs/releases/v0.4.0.md#rc6--real-merge-validation-and-hardening). Keep checks local and commits marked `[skip ci]`. Do not invoke Actions, publish, tag, contact testers or change main or the v0.3.1 branch.

- Use [the offline kit](docs/verification/rc.6/README.md) with `--rc6` for RC.5 to RC.6. Candidate SHA-256 `48bb3c3d1b84844d4109bcb01d0d0bde03a9aac75efc7697d16385b867fe1985`. The Windows reports are for RC.2 only. Collect native Windows and macOS results against this exact package.
- The [Linux matrix](docs/verification/v0.4.0-rc.6.md#docker-and-totals) passed 1,500 cases including 52 Docker tests. All 16 upgrade paths passed. The 18,589 prior observations and 403 deep audits matched. Retain five containerd broken-pipe messages and 54 unmatched security inventory entries in the record.
- Read [the replay and controls](benchmark/accuracy/rc6/README.md). The 39 public merges include a manual resolution and a reverse-only incoming manifest mismatch. The two preselected repairs already existed on one parent. The 16 constructed cases improved from 4/8 to 4/4 effective precision. The projects are now seen. Reserve fresh projects before any further detector tuning.
- The original effective precision gate stays open at 8/12. The [threshold command](benchmark/accuracy/rc6/README.md#check-the-original-gate) exits 1 as expected. Four pairs lack destination or enforcement evidence. Obtain actual caller and provider contracts before clearing them. Do not pool test groups, change labels or assume different services cannot communicate. Explain any future evidence change before revising the frozen expectations.
- Review [the routing and cap assumptions](docs/discovery.md#rc6-pagination-checks). Recheck strict policies and use cache rc.6-1. Repeat the [installed comparison](TESTING.md#rc6) whenever either tip changes. Keep the default 12,000-module coverage limit visible.
- Collect [independent technical review](docs/verification/rc.6/review.md), [production evidence](docs/verification/rc.2/production.md) and [developer validation](docs/beta.md) separately. Refresh package and runner security evidence before any release decision. Preserve the 0.3.1 release sequence.

## Earlier RC.5 evidence

**RC.5 on `feature/v0.4.0` · Keep publication on hold.** [Local verification](docs/verification/v0.4.0-rc.5.md) · [Package source 241b420](https://github.com/Moeeryani/mergeproof/commit/241b420a08190401ff6b69ff79c3b365dfd444e4) · [Remaining gates](docs/releases/v0.4.0.md#rc5--effective-precision). Use local tests and `[skip ci]`. Keep GitHub Actions, external posting, tags and publication off. Preserve main, v0.3.1 and release order.

- Use the [offline kit](docs/verification/rc.5/README.md) for RC.4 to RC.5. The candidate tarball SHA-256 is `68ebe64cf8925f77f2421fd14ece3b4ddce8fccf4e79e191ac9a37b67eec4262`. Use `--rc5` for build, tests and report intake. [Native Windows evidence](docs/verification/rc.2/windows/REPORT.md) covers RC.2 only. Both native platforms remain open for RC.5.
- [Linux results](docs/verification/v0.4.0-rc.5.md#docker-results) cover 1,476 passes including 52 Docker tests across four Node versions. All 16 upgrade paths passed. The Alpine inventory retry matched the earlier pinned assessment. Keep the 54 unmatched entries visible. The 18,589 stored observations and 403 deep audits matched.
- Preserve the [frozen comparisons](benchmark/accuracy/rc5/README.md). With evidence, the guard and configuration groups reached 8/8 and 2/2. The original JSON diagnostic is still 8/12 effective precision. The four ambiguous trees admit both an independent and a failing external consumer. Do not clear them by assuming names imply independent services. Keep all four in the workload denominator.
- Verify the actual operation, enabled flags, runtime overrides and any off-repository callers. Check existing suppressions for variable addresses. Use a new scan cache. The [consumer check](docs/discovery.md#rc5-pagination-evidence) accepts only a narrow standalone form. The two public deployment projections and earlier cohorts are now seen. Reserve fresh repositories and independent production labels before further tuning.
- Repeat the [local matrix](TESTING.md#rc5) and installed Git comparison on both current tips. Preserve the inventory timeout and Docker logs. Obtain [independent review](docs/verification/rc.5/review.md), [real developer sessions](docs/beta.md) and [production evidence](docs/verification/rc.2/production.md) separately. Refresh release security evidence before any distribution decision.

## Earlier RC.4 evidence

**RC.4 on `feature/v0.4.0` · Hold publication.** [Verification](docs/verification/v0.4.0-rc.4.md) · [Package source 205e63d](https://github.com/Moeeryani/mergeproof/commit/205e63d208a5523af1a0be33101dd10677ceeae4) · [Checklist](docs/releases/v0.4.0.md#rc4--service-routing-and-precision). Keep work local. Use `[skip ci]`. No GitHub Actions, publishing, tags, main edits, v0.3.1 branch changes or outreach.

- The [kit](docs/verification/rc.4/README.md) upgrades patched RC.3 (44f2ee7) to RC.4. The candidate SHA-256 is `a02531d715acd1b505e596a495a287bdba4dd2a98cc20afc1b736ac9585751b4`. Use `--rc4` for the native scripts. The earlier local b3a735e was superseded when concurrent commits through 563a5c1 were integrated. Never use its archive, caches or previous Python and PHP images.
- The [Linux matrix](docs/verification/v0.4.0-rc.4.md#local-matrix) passed 351 local and 13 Docker cases per Node version, 1,456 total including repetitions. Both guest jobs and both host wrappers exited 0. The [runner inventory](docs/verification/rc.4/runner-advisories.json) covers the patched images. Keep the unmatched origins and the two Docker broken-pipe log messages visible.
- Read the [scorecard and coverage](benchmark/accuracy/rc4/README.md) together. The original diagnostic reached 8/8 correct warnings and 8/8 recall. Four different-service cases became INCOMPLETE, leaving twelve items requiring attention. Verify the actual destination and enforcement code. If confirmed, declare a hard limit in target policy. Do not treat unknown callers as safe. Check exit 3 handling, suppressions and rule exports before deployment.
- The two new application routes and all prior projections count as seen. Reserve fresh projects and label the operation and behavior independently before further detector tuning. Include real deployments with off-repository consumers and paired safe controls. Compare abstentions and total manual workload alongside precision and recall. Keep the original datasets and scoring rules intact.
- Follow the [local matrix](TESTING.md#rc4), collect genuine native Windows and macOS reports, [second review](docs/verification/rc.4/review.md), [production labels](docs/verification/rc.2/production.md) and [developer validation](docs/beta.md) separately. Repeat the installed audit and scan on both current Git tips. Refresh dependency and runner evidence before an authorized release. Preserve the existing release order.

## Earlier RC.3 evidence

**RC.3 on `feature/v0.4.0` · Hold publication.** [Local verification](docs/verification/rc.3/limits.md) · [Limit and arithmetic checks](benchmark/accuracy/limits/README.md) · [Package source 44f2ee7](https://github.com/Moeeryani/mergeproof/commit/44f2ee777799261991998fafbe6b0bd48a83a2f1) · [Readiness checklist](docs/releases/v0.4.0.md#rc3--accuracy-and-semantic-verification). Keep testing local. Use `[skip ci]` on development commits. Do not use GitHub Actions, publish, tag, merge to main, change the v0.3.1 branch or contact testers.

- Rebuild from the pinned commit or use the [RC.3 offline kit](docs/verification/rc.3/README.md). The npm archive SHA-256 is `f853a851eb12c143cc32cb2f9ce12aa7f1ce114df13db9b41cfb62d1f6e9300d`. The RC.2 package in that kit is the upgrade source. Add `--rc3` to native kit build, intake and test commands. Keep older reports separate. Repeat the [installed audit and scan](TESTING.md#rc3) on a clean checkout whenever either Git tip changes.
- Rebuild the Python and PHP images with the new krb5-libs floor. The 21 December Alpine feed lists CVE-2026-155441 as fixed in 1.22.5-r0. The prior local Python and PHP images contain 1.22.4-r0. Do not reuse them. The skill code in 44f2ee7 matches 68e522f byte for byte.
- The earlier [RC.3 matrix](docs/verification/v0.4.0-rc.3.md) covers 3f9eb4c. Recheck archive digests and use a fresh cache. The cache prefix advances to rc.3-2. Linux Node 20, 22, 24 and 26 each passed 346 local tests at 68e522f and 13 Docker cases at 44f2ee7. All 16 upgrade paths and 403 historical comparisons passed. Both installed static checks at cc1276d against main 7b43f7c passed with 200 inputs and no findings or gaps.
- Direct evidence of an unchanged standalone cap cleared all six false warnings in the new pagination projections. All three rejections still warned. The same six false warnings persisted without the code. Explicit units cleared six incompatible comparisons. The original JSON score stays at 8/12. Review actual enforcement, suppressions and declared limits. See [scope and assumptions](docs/discovery.md) and [numeric limits](docs/guide.md).
- The six pagination projects, three additional unit and rounding projects and previous [numeric controls](benchmark/accuracy/rc3/README.md) all count as seen. Reserve fresh examples before further tuning. The 51 constructed trees do not establish production accuracy. Use `--rc3` for [history comparison](docs/verification/v0.4.0-rc.3.md#history-and-coverage) and preserve the beta.2 dataset.
- Collect native Windows and macOS results only on those systems. Arrange [independent review](docs/verification/rc.3/review.md), [production labels](docs/verification/rc.2/production.md) and [real developer sessions](docs/beta.md) separately with approval. Keep the freeze and release order. Refresh runner and dependency advisories before any authorized release.

## Earlier RC.2 evidence

**[RC.2 native test kit and independent review packet](docs/verification/rc.2/README.md)** · [Local results](docs/verification/rc.2/results.md). The same [offline ZIP](docs/verification/rc.2/mergeproof-rc2.zip) contains the PowerShell and macOS launchers plus the reviewed RC.1 and RC.2 archives. Verify the ZIP before extraction. Collect consented reports privately, keep failures and skips, and use the [review worksheet](docs/verification/rc.2/review.md) and [production evidence card](docs/verification/rc.2/production.md) separately. The native and independent gates remain open.

**RC.2 guard and suppression fixes · Hold publication.** The [verification report](docs/verification/v0.4.0-rc.2-guards.md) covers [package source 9b48b9d](https://github.com/Moeeryani/mergeproof/commit/9b48b9dbdfc385869a68599b9bc0f12e2a596f36) on `feature/v0.4.0`. Keep all testing local. Do not use GitHub Actions, publish, tag, merge to main, contact testers or modify the v0.3.1 branch. Use `[skip ci]` on development commits.

- Two offline builds matched SHA-256 `4711ad72d2a5ef575eef57997e5e62838688185817e348e1ad296a89b280f1a0`. Earlier RC.2 builds use the same version with different bytes. At bd4958c against main at 7b43f7c both installed static checks passed with 187 parsed inputs and no findings or gaps. Repeat [the comparison](TESTING.md#rc2) whenever either tip changes.
- Linux on Node 20, 22, 24 and 26 passed 334 non-container and 13 Docker cases each. All 16 upgrade paths passed. Review the [Docker run notes](docs/verification/v0.4.0-rc.2-guards.md#docker-matrix) for the interrupted guest and outer shell status. Use a host that reaps helpers. Verify guest and wrapper results separately.
- The [getter and identity comparison](benchmark/accuracy/guards/README.md) matched 14 upstream expectations in constructed cases. Treat those three projects as seen. All five failing authored guards warned. The three safe capped getters are INCOMPLETE. Shadowed calls can still be outside analysis. All 12 changed identifiers prevented stale suppression reuse. Review [migration details](docs/discovery.md#product-identity-and-suppressions) and declarative rules for shared inventory.
- Default scans still omit 9,000 of 12,000 modules on the largest fixture. On a sufficiently provisioned machine, `--memory-mb 1536 --max-modules 12000` verified all 12,000, detected the fault and passed after repair. Old scan caches rebuild automatically. Standard audits retain their former limit.

### RC.2 follow-up at the time

Keep the [freeze](docs/releases/v0.4.0-freeze.md). Get a second review of SKU exclusions, identity digests, getter scope handling and the opt-in module budget. Record independent findings and any disagreements. An automated replay does not complete this gate.

The [previously evaluated pagination cases](benchmark/accuracy/identity/README.md) still include four false warnings for accepted over-limit requests. Unrelated numeric limits also produce false warnings. Establish actual enforcement and the relationship between endpoints before changing inference. Keep the [separate 14 pagination labels from six projects](benchmark/accuracy/review/README.md#reserved-pagination-evidence) unscored and out of development. Pin a candidate and evaluation protocol before using them. Reserve new independent evidence before any other detector revision.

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

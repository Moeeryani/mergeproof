# MergeProof agent handover · 16 December 2026

**[RC.1 GitHub prerelease](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.1-rc.1) published at 678f4c0 and verified on [npm rc](https://www.npmjs.com/package/@moeeryani/mergeproof/v/0.3.1-rc.1).** The owner approved deferring native Windows and macOS validation for this candidate only. Complete those checks before stable. Keep main and npm latest unchanged until explicit stable approval.

**Current stage** · Read the [v0.3.1 stable readiness report](docs/verification/v0.3.1.md) first. The branch stages version 0.3.1 for local testing. Its npm and Git tag examples are prospective. Use `node skills/mergeproof/scripts/cli.mjs demo` or the published RC until promotion. [Stable CI](https://github.com/Moeeryani/mergeproof/actions/runs/49722596476) remains blocked before execution.

## Product and launch strategy

**Start with [MARKETING.md](MARKETING.md)** for the portable eight-chapter strategy, including seven commit-pinned direct alternatives, adjacent tools, a six-week editorial calendar, 90-day pilot, copy, metrics and launch decisions. The linked topic files below preserve the operational details and earlier benchmark evidence. Keep the standalone edition and topic files aligned when decisions change.

The seven direct alternatives were researched through public documentation. No new tool comparisons ran during this marketing update. Preserve the earlier Git and oasdiff results and their limitations. Prioritize a merged-result CI baseline, crosswire for Python and DriftWatch and conflict-check for parallel work. Recheck capabilities before any public comparison.

After explicit campaign approval, capture a baseline and observe five consenting maintainers using the checkout demo. Record completion separately from real project activation and follow-up. This documentation handoff grants no permission to resume engineering, publish a release, send outreach, start tracking or spend money.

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

The working branch is **feature/v0.3.1** in Moeeryani/mergeproof. The stable fallback is v0.3.0 at 7b43f7c. The beta channel stays on 0.3.1-beta.2. Check the [publication record](docs/verification/v0.3.1-rc.1.md#publication) before taking any release action.

## What is saved

| Commit | Work |
| --- | --- |
| f5a7abf | Feature freeze, version metadata, platform-specific Python discovery, UTF-8 AST parsing, generated regression launchers, Node test discovery, six-job CI matrix and Python archive verifier |
| 3e99ef9 | First attempt at retrying temporary directory locks and execution of generated Python tests by path |
| 1dcf9d1 | VS Code resolves Windows Node and globally installed npm CLI paths without shell interpolation. Added editor tests |
| 7405cb1 | Shared cleanup helper covering locks before recursive removal, regression for persistent failure, portable hostile-filename fixture |
| a3430dc | Optional strict permission check for release archives. Original RC package input |

The stable build uses 149cc14. The archive is reproducible from Git. Scratch clones, dependency caches, local Wine prefixes, credentials and temporary binaries are excluded. The standalone skill lives in skills/mergeproof. Keep the CLI, report, audit, MCP and package versions aligned.

## RC.1 validation history

The [RC verification record](docs/verification/v0.3.1-rc.1.md#resumed-validation) supersedes the initial Linux and replay notes below. The [earlier six-job run](https://github.com/Moeeryani/mergeproof/actions/runs/49717926582) still could not start tests. After the owner clears the billing lock, run the full matrix on the current candidate, repeat the native lock-sensitive and editor checks, and attach the evidence here. These checks remain mandatory for 0.3.1 stable. The installation and [archive regressions](TESTING.md#release-archive-regressions) are reproducible from the branch.

## Uncertainties at the original handoff

1. **Native platforms.** [GitHub Actions run 49713640551](https://github.com/Moeeryani/mergeproof/actions/runs/49713640551) could not start any job because GitHub reported a billing lock. The workflow targets Ubuntu, macOS and Windows with Node 20 and 24. The run predates later fixes. Use the current head when runners become available. Only the owner can address account billing. No billing settings were changed.
2. **Windows compatibility.** An early Wine run had 38 passes, 41 failures and 11 skips. Of the failures, 38 explicitly reported EBUSY. The other three involved the conflict exit code for a path containing spaces, the hostile draft filename and MCP inspection. The first retry implementation still allowed an intermittent MCP failure. The replacement retries the entire removal up to five times and propagates persistent failures. A focused Windows integration rerun passed three tests with two POSIX skips. The final Windows suite was interrupted after 48 reported cases, including one skip. Its remaining cases are unknown. Do not combine results from different revisions into a full pass.
3. **Coverage.** The 2,000-tree replay matched beta.2, with 1,999 REVIEW and one BLOCK. Only 23 REVIEW rows contained findings. REVIEW is a request for inspection, not a confirmed defect. The 52 former incomplete rows and three former unsupported histories are accounted for in [beta.2 evidence](benchmark/review/beta2/README.md). Thirty rows retain scope caveats. Preserve these disclosures. The replay predates the final cleanup changes.
4. **Packaging.** A private build umask produced 0600 files and a 0700 CLI. The corrected clean builds used umask 022 before checkout, producing 0644 files and a 0755 CLI. The final verifier requires HEAD followed by --release to check modes. Do not reuse an earlier build or assume an identical version string means identical bytes.

## Validation sequence

Start from a fresh clone and check for newer work before editing. The following commands use a POSIX shell.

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

Keep stable promotion separate. Retain 0.3.0 as the fallback. After stabilization, begin v0.4.0 alpha.1 with verdicts, evidence levels, policy and coverage. Keep routine reviews separate from actionable failures. Preserve all planned stages and record evidence for any deferred work.

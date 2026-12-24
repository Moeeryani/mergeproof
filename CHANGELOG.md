# v0.4.0

- Analyze SQL writes and stored procedure reads. Keep unsupported operations visible.
- Require applicable evidence for impact checks and distinguish unresolved comparisons from verified results.
- Reduce Git startup overhead for standard Windows installations.
- Add reproducible behavioral evaluations and Windows editor verification.

Windows x64 passed local checks on Node 20, 22, 24 and 26. Docker, native Linux and macOS, and independent production accuracy validation remain outstanding. See the [release notes](https://github.com/Moeeryani/mergeproof/releases/tag/v0.4.0).

# v0.4.0-rc.8 · Local candidate

- Extend SQL mutation and procedural analysis, including INSERT, UPDATE and DELETE. Surface unsupported operations for review. Optional replay and caller-supplied probes remain opt-in.
- Add bounded checklist evidence in impact reports. Reject mismatched revisions and unfinished scenario counts. Rebuild the parser cache on upgrade.
- Keep full reports on disk and show compact evidence first. Run local tests separately from the Docker matrix. Expand Git for Windows coverage.
- [Readiness and rollback](docs/verification/v0.4.0-rc.8.md). Stable publication is on hold.

# v0.4.0-rc.7 · Unpublished candidate

- Trace an exact two-record JSON re-export to a standalone caller. Resolve matching numeric rejection guards without repeating an advisory. Keep potential conflicting reads in Python, PHP, JS and TS visible. Review the [assumptions](docs/discovery.md#rc7-pagination-checks) before relying on an exclusion.
- Preserve the four original unknown destinations and record [48 separate controls](benchmark/accuracy/rc7/README.md). Prepare [independent validation](benchmark/accuracy/rc7/INDEPENDENT.md), an [offline upgrade kit](docs/verification/rc.7/README.md) and [signed index checks](docs/verification/rc.7/security.md). No new public commands or runtime dependencies.

# v0.4.0-rc.6 · Unpublished candidate

- Recognize exact conditional caps and assignment before export in a standalone consumer. Support strict service equality in either operand order.
- Recheck provider uniqueness in all four snapshots. A second provider or possible importer can restore a warning. Review strict policies and the [analysis limits](docs/discovery.md#rc6-pagination-checks). Existing scan caches rebuild automatically.
- [Historical replay](benchmark/accuracy/rc6/README.md) covers 39 real merges. On separate paired controls, all four false alerts were removed and all four violations remained visible. The original four ambiguous mismatches stay open. See [verification](docs/verification/v0.4.0-rc.6.md).

# v0.4.0-rc.5 · Unpublished candidate

- Recognize a standalone same-service pagination guard and stable address bindings from a committed environment map. No new flags or dependencies. See [assumptions and fallback behavior](docs/discovery.md#rc5-pagination-evidence).
- Rebuild scan caches automatically. Review suppressions for placeholder addresses. An explicit hard limit still takes precedence.
- [Count every decision needing attention](benchmark/accuracy/rc5/README.md). With the guard present RC.5 eliminates four false alerts. The original diagnostic lacks that evidence and remains at 8/12. [Verification and limitations](docs/verification/v0.4.0-rc.5.md).

# v0.4.0-rc.4 · Unpublished candidate

Check explicit service addresses and integer ports when inferring pagination limits. Preserve the four numeric states when a cross-service route cannot be established. Affected mismatches now report INCOMPLETE (exit 3) and stay out of automatically exported rules and counterexamples. Check strict-policy and CI handling, and recheck suppression fingerprints after service changes.

The candidate includes the [updated RC.3 fixes](docs/verification/rc.3/limits.md) for capped consumers, arithmetic, units and patched runner dependencies. See [migration notes](docs/discovery.md), [accuracy and coverage](benchmark/accuracy/rc4/README.md) and [verification](docs/verification/v0.4.0-rc.4.md).

# v0.4.0-rc.3 · Unpublished candidate

- Evaluate bounded numeric getters, aliases, single-argument wrappers, conditionals and two-argument Math.min and Math.max in supported JavaScript guards. Recognized shadowed calls now report incomplete coverage. Analysis never executes a project getter.
- Use stable explicit routing and unit metadata to rule out unrelated cross-file comparisons. [Review suppression fingerprints](docs/discovery.md) after changes to this metadata. Different service names alone still warrant investigation.
- Prioritize connected modules when an ordinary audit exceeds its 3,000-module budget. The cache rebuilds automatically. Existing CLI flags, API, policies and resource defaults stay unchanged.

See the [accuracy results and limitations](benchmark/accuracy/rc3/README.md), [local verification](docs/verification/v0.4.0-rc.3.md) and [offline installation kit](docs/verification/rc.3/README.md).

# v0.4.0-rc.2 · Unpublished candidate

Disable automatic Git maintenance in disposable fixtures and the CLI demo to prevent detached jobs from accumulating. The [local Docker check](TESTING.md#docker-verification) verifies the engine and local images before running the 13 cases serially.

Use [patched local runners](docs/runtime.md#runner-selection) for opt-in execution. Set MP_NODE and MP_UNITTEST to reviewed plain image IDs or supply an explicit immutable image. The PHPUnit runner now uses Alpine and disables test history on the read-only filesystem. [Compare installed Alpine packages with local advisory feeds](TESTING.md#alpine-runner-advisories) before use. The frozen API is unchanged.

Correct [cross-file limit discovery](docs/discovery.md#product-identity-and-suppressions) for different stable product SKUs. Inferred quantity and pagination warnings now account for sibling record identities in suppression fingerprints. Recheck affected suppressions. Declared rules retain their existing behavior.

Compare the installed deep audit and scan with Git in a disposable clone using the [candidate check](TESTING.md#rc2). See the [readiness decision, exact artifact hashes and remaining blockers](docs/verification/v0.4.0-rc.2.md).

# v0.4.0-rc.1 · Unpublished candidate

Freeze the beta.3 feature set, CLI and API. Check the [public contract](docs/releases/v0.4.0-freeze.md) against the prior package and verify parser sources and licenses. The optional Docker recipes now pin JavaScript dependencies, Python wheels and the Debian base. Rebuild optional images from the complete [runner directory](integrations/runners) to use the fixes. Vitest runs with file parallelism disabled. See [release notes, local checks and unresolved gates](docs/verification/v0.4.0-rc.1.md).

# v0.4.0-beta.3 · Unpublished development

Explore [five offline demos](examples/playground/index.html) in English or Arabic. Reproduce the results with Git and check the migration with SQLite. Add [English](docs/handbook.md) and [Arabic](docs/handbook.ar.md) handbooks, a tested trusted plugin example, a [local installation and upgrade checker](TESTING.md#beta3) and a voluntary [feedback protocol](docs/beta.md). See [verification and remaining gates](docs/verification/v0.4.0-beta.3.md).

# v0.4.0-beta.2 · Unpublished development

Add [MergeProof Bench](benchmark/mergeproof-bench/README.md), an offline dashboard, reproducible Git history and repair checks, controlled catalog merges and boundary tests. The [verification report](docs/verification/v0.4.0-beta.2.md) documents four false warnings and four missed dynamic violations. Detector behavior is unchanged from beta.1.

# v0.4.0-beta.1 · Unpublished development

Add [guided setup and compact evidence](docs/guide.md#guided-review-and-reports), filterable signal groups, versioned JSON counts and indexed SARIF rules. Preview GitHub comments and Checks offline. [Sending](docs/guide.md#github-review-delivery) requires explicit flags and a verified same-repository PR. Add VS Code diagnostics, structured MCP evidence and local CI checks. See [verification and limits](docs/verification/v0.4.0-beta.1.md).

# v0.4.0-alpha.6 · Unpublished development

Add opt-in [incremental scans](docs/guide.md#incremental-scans-and-resource-limits) and bounded asynchronous batches. Reuse compact parser results and dependency indexes, prioritize changed workspace dependencies and report omissions. Support cancellation, deadlines and adaptive budgets. See the [synthetic benchmark](benchmark/performance.mjs) and [Linux verification](docs/verification/v0.4.0-alpha.6.md).

# v0.4.0-alpha.5 · Unpublished development

[Preview a repair](docs/guide.md#repair-previews-and-regression-tests) for a declared JSON limit, membership or subset failure. Recheck both parents' requests, competing contracts and other findings in an isolated Git tree. Generate Node, Jest, Vitest, pytest, unittest or PHPUnit tests, optionally with an application adapter. Explicit verification compares repeated runs across five snapshots. Model explanations and bounded capacity suggestions require separate consent. See the [demo](benchmark/repair.mjs) and [local checks](docs/verification/v0.4.0-alpha.5.md).

# v0.4.0-alpha.4 · Unpublished development

Add local [merge planning](docs/guide.md#parallel-changes-and-merge-order) with `matrix`, `stack`, `worktrees` and `watch`. Check every simulated prefix against the original target policy. Show shared dependencies, conflicting orders, budget gaps and sequencing suggestions. Worktree scans use private indexes and require opt-in for untracked contents. See the [three-branch demo](benchmark/parallel.mjs) and [verification record](docs/verification/v0.4.0-alpha.4.md).

# v0.4.0-alpha.3 · Unpublished development

Add an [interactive semantic dependency graph](docs/guide.md#semantic-dependency-graph) with typed links, four-snapshot comparisons, declaration changes and advisory findings. Graph and DOT commands include impact analysis. Other audits can opt in with `--impact`. See the [SQLite demo](benchmark/impact.mjs) and [local verification](docs/verification/v0.4.0-alpha.3.md).

# v0.4.0-alpha.2 · Unpublished development

Add ten [business rules](docs/contracts.md#business-rules-in-040-alpha2), numeric counterexamples and optional Z3, Hypothesis and fast-check adapters. Keep inferred rules advisory by default. See the [Linux verification](docs/verification/v0.4.0-alpha.2.md) and [alpha.1 evidence mode](docs/verification/v0.4.0-alpha.1.md).

# v0.3.1-rc.1

Freeze features for verification. Use the Windows Python command and UTF-8 parsing, launch generated checks through Node for JavaScript entry points, and verify npm archive contents against Git. [Release evidence](docs/verification/v0.3.1-rc.1.md).

# v0.3.1-beta.2

Compare every best common ancestor for histories with up to eight bases. Group repeated review prompts while retaining per-file evidence. Extend module and bundle budgets, batch Python parsing, support ambient TypeScript declarations and CommonJS scripts, and disclose recovered syntax and test inputs separately. See the [verification results](benchmark/review/beta2/README.md).

# v0.3.1-beta.1

Check ordered Git markers including longer delimiters and more file types, surface conditional export reorderings, and mark non-object package manifests incomplete. [Independent checks and replay](benchmark/review/beta1/README.md).

Explain empty REVIEW outcomes in CLI and HTML reports. Keep the manifest removal warning when an incoming branch removes both npm files and suppress redundant inferred mirror alerts for the retired pair. See the [v0.3.0 review baseline](benchmark/review/README.md).

# MergeProof v0.3.0

Review Flask, FastAPI and Express route collisions and missing Django migration dependencies. Add trusted programmatic checks, standalone Node and pytest integer-limit tests, improved JavaScript scope handling, skipped-file diagnostics, real editor and MCP client smoke tests, and an offline benchmark explorer.

## Python calls and registry checks

Compare Python keyword and positional arguments with scoped import and return analysis. Enumerate conflicting owner pairs across branches. Handle JSON with a leading byte order mark, inspect markers in up to 3,000 changed files and avoid truncation alerts for field roles lacking a counterpart. Add [independent registry and Python checks](benchmark/registry/README.md).

## Source analysis and integrations

Add source analysis, cross-branch contract hints, interactive dependency browsing, SARIF and DOT exports, generated static regressions, local project detection, read-only MCP tools and optional CI and editor integrations. Docker execution now compares the common ancestor and both parents to the candidate and records repeated attempts. See the [release guide](docs/guide.md) for scope and compatibility.

# MergeProof v0.2.0

Detect competing Django migration leaves and identifier collisions. Track reordered records by stable key. Discover JSON and YAML business rules from field relationships and shared history. Export advisory candidates, inspect YAML OpenAPI references, flag committed conflict markers and removed TypeScript exports, and compare an optional Node test across three Docker snapshots. Read the [historical conflict replays](benchmark/SCALE.md) and the [public benchmark](benchmark/PUBLIC.md) for measured limitations.

# MergeProof v0.1.0

First public release. Compare two committed branches, inspect a GitHub PR locally or review a recorded two-parent merge. Includes a reusable agent skill, JSON contract checks, offline HTML reports, an interactive checkout demo and a reproducible synthetic benchmark.

Start with the [quickstart](https://github.com/Moeeryani/mergeproof/tree/v0.1.0#try-it-locally). Install the downloaded CLI with `npm install -g ./moeeryani-mergeproof-0.1.0.tgz`. Unpack the skill ZIP into your agent's skills directory for manual installation. Open demo.html locally for a sample report.

Review is always required. Business constraints need declared rules. The benchmark covers generated examples only.

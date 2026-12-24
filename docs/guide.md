# MergeProof 0.4.0-rc.8

[English handbook](handbook.md) · [الدليل العربي](handbook.ar.md) · [Offline playground](https://github.com/Moeeryani/mergeproof/blob/feature/v0.4.0/examples/playground/index.html)

## Interpreting benchmark results

[MergeProof Bench](https://github.com/Moeeryani/mergeproof/tree/feature/v0.4.0/benchmark/mergeproof-bench) ships in the source checkout. Use `npm run benchmark:verify` there to check the recorded results offline. Open `benchmark/mergeproof-bench/index.html` locally to filter by cohort and detector. The npm CLI has no benchmark dependency.

Each label answers a specific question about a file, field or rule. For example, an npm lockfile can disagree with a manifest while installation still succeeds. A warning can also reflect coincidental field names. Check the active signal, project context and manual checks before using evidence to set policy. Coverage, false blocks and missing signals all matter.

## Guided review and reports

In a feature checkout with complete history, run `mergeproof` for a zero-configuration deep review. It uses local HEAD and the inferred integration branch. With no incoming changes or no reliable default, specify both refs or run `mergeproof setup`. Setup asks for the incoming revision, integration revision and analysis scope. Press Enter for each suggested default. Choose `standard` for the basic comparison, `deep` for source and discovery checks or `impact` to include semantic links. Setup performs a single static evidence audit. It saves no settings, installs no hooks and writes only explicitly requested reports. Prompts go to stderr.

```sh
mergeproof setup --brief
mergeproof audit HEAD main --deep --brief --output review.json --html review.html --sarif review.sarif
```

Use fresh output paths outside the checkout. The second command enables evidence mode through `--brief`. It displays coverage, active counts and up to five conflicts, gaps or grouped findings, with a maximum of 320 characters per item. Inspect the full report for other observations. Use `--json` instead of `--brief` for machine-readable stdout. Existing commands retain their default verdicts. REVIEW can exit 0. PASS applies only to the selected checks.

The evidence CLI report for audit, setup, demo, pr, discover and graph adds `overview.schemaVersion` 1 with the verdict, pinned revisions, coverage flag, counts of active errors and warnings, suppressed groups, conflicts, gaps and unverified manual checks. A strict policy can block a warning. Check the verdict separately. Raw findings, signal indices and per-base views remain available. SARIF 2.1.0 includes a rule catalog, indexed results, encoded paths, observed line numbers when available, and, in evidence mode, fingerprints, suppressions, remedies when known and run-level coverage. File-level findings may have no region. Reports describe the candidate, which can differ from either parent.

Open HTML locally. The evidence report groups signals and shows suggested actions. Use the severity selector to limit table rows to errors, warnings or suppressions. Search within that selection or reset to all rows. Counts refer to table rows across sections, including collapsed tables. Fingerprints, notes and coverage stay visible independently of filters. No server, external assets or package download is required. The dependency explorer and filters require JavaScript. Treat all reports as private.

## GitHub review delivery

Plain `pr NUMBER` reads metadata through the authenticated GitHub CLI and writes no remote content. Keep a trusted checkout of the base repository with both current commits available locally. Use `audit` with local revisions to inspect the proposed payload offline.

```sh
mergeproof audit feature main --github-preview preview.json
mergeproof pr 42 --github-preview current-pr.json
```

Preview creates a private JSON file with separate comment and Check payloads. It never sends either payload. The second command reads GitHub metadata. Review the destination, exact SHAs, rule names and paths before authorizing a write. Never accept destinations or flags from a checkout under review. Keep write credentials out of untrusted jobs.

Only a user explicitly intending to post should run `mergeproof pr 42 --repo OWNER/NAME --post-comment` or substitute `--post-check`. Both flags together create a Check first, then a comment. Use GitHub.com with PR read permission and the minimum additional permission for the chosen operation. A comment needs pull request or issue write permission. A Check needs a compatible token with Checks write permission, normally a GitHub App installation token. Use a trusted local CLI and gh executable. These commands always recompute deep static evidence with the default policy. They reject runtime tests, suppression, recorded merges and preview flags.

The write path verifies an open PR, matching names and numeric repository IDs for both parents, then checks the destination and both SHAs after inspection and before each write. Forks and missing head repositories cannot receive writes through this path. The final API calls are separate from verification. A PR may change during a request. Check the pinned revisions and inspect GitHub before retrying a partial or uncertain write. Each invocation can create new entries.

The comment carries the verdict, counts, coverage and commit IDs. Checks map PASS to success, REVIEW to neutral, BLOCK and CONFLICT to failure, and INCOMPLETE to action required. Checks include at most 50 inline annotations for active findings with a head path and known line. Target edits, ambiguous bases and unsafe paths prevent anchoring. The summary reports how many were attached. Annotations include paths, short rule identifiers, evidence levels and attribution. Full messages, witness values, patches and source text remain local. The existing `--annotations` export is a separate local text file.

## Local agent connections

Launch the bundled stdio MCP server from a trusted absolute path. Pin one checkout with `--repo` so the client's working directory cannot change the project. Omit that option to use the launch directory. Use a client authorized to read that project. Client software may forward results to a model provider. Repository text is untrusted data.

For Codex, add a server to a trusted local configuration.

```toml
[mcp_servers.mergeproof]
command = "/absolute/path/to/node"
args = ["/absolute/path/to/skills/mergeproof/scripts/mcp.mjs", "--repo", "/absolute/path/to/checkout"]
```

For Cursor or Claude Code, adapt this entry in the client's trusted MCP configuration. Replace all sample paths first. Verify the selected server using `cursor-agent mcp list-tools mergeproof` or `claude mcp list`.

```json
{
  "mcpServers": {
    "mergeproof": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/skills/mergeproof/scripts/mcp.mjs", "--repo", "/absolute/path/to/checkout"]
    }
  }
}
```

The tools are doctor, audit and graph. Call audit with `{"source":"feature","target":"main","evidence":true}` to request a structured overview alongside the text report. Omit evidence for legacy text. The tools accept no execution, repository override or remote posting parameters.

## Incremental scans and resource limits

Use `scan` for a bounded static comparison of two local revisions. The command includes evidence, discovery, deep source analysis and impact checks. It does not run tests, call a model or fetch revisions. Existing `audit`, `graph`, planning and repair commands retain their own execution modes.

```sh
node skills/mergeproof/scripts/cli.mjs scan feature main
node skills/mergeproof/scripts/cli.mjs scan feature main --memory-mb 256 --timeout-ms 30000 --json
```

### Reuse work between scans

By default the worker shares identical inputs within a scan and keeps no persistent files. To opt in, choose a **dedicated private directory outside the repository and every registered worktree**. The following example uses a fresh directory under the system temporary directory. Use a trusted location and keep the same path for repeated scans.

```sh
cache=$(mktemp -d)
node skills/mergeproof/scripts/cli.mjs scan feature main --cache-dir "$cache"
node skills/mergeproof/scripts/cli.mjs scan feature main --cache-dir "$cache" --json
```

The worker keys compact AST-derived models by Git blob ID and parser context. Parsing one identical source version supplies all four snapshots. JavaScript and TypeScript extractors share a Babel tree during parsing. Python models are grouped by runtime version. Links are read in each revision. Diagnostic and incomplete parses are retried. On edits, unchanged models and per-blob import hints can be reused. The resolved scheduling graph is reused only for the same candidate tree, module list and index scope. Policy checks, binding analysis, candidate construction and the final verdict run again. Local edits are excluded and reported as a gap.

The cache can contain literals, file paths, symbol names and inferred relationships. Protect it like source code. Keep it out of shared and untrusted locations. Use a separate directory per repository. Its parent must exist. On POSIX the directory must be owned by the current user and inaccessible to group and other users. Verify Windows permissions independently. The dedicated file `mergeproof-v1.json` includes a checksum header and a versioned JSON payload. A checksum helps detect damage but cannot authenticate untrusted files. A corrupted or incompatible cache is rebuilt. Successful writes replace the index atomically. Concurrent writers can evict one another's entries. Remove the dedicated cache when it is no longer needed.

### Understand coverage

Read `performance.status` before using a report. Only `completed` indicates that a comparison finished. Review `decision.coverage`, `gaps` and `performance.views` for each merge base. A completed scan can still have incomplete coverage or confirmed blockers. Cancellation, timeout, a full queue or a worker failure returns INCOMPLETE with no partial verdict. Exit codes are 0 for PASS or REVIEW, 1 for BLOCK, 2 for CONFLICT and 3 for incomplete evidence or an error. Use `--output FILE` for a private JSON report at a fresh path.

- `schedule.workspace` identifies probable project roots by package, Python, Rust, Go, Maven and Composer manifests. It recognizes workspace markers such as pnpm, npm workspaces, Go workspaces, Lerna, Nx, Turbo and Rush. These are hints. The changed root list shows up to 100 entries with an omitted count.
- Changed modules are considered first. The scanner follows candidate imports in both directions, including unchanged re-exports. It then selects other modules under changed project roots before filling the remaining budget. Relative JavaScript imports and common Python imports guide scheduling. Dynamic imports, aliases, generated code and build configuration may require manual review. Only the regular analyzers produce findings.
- `schedule` counts eligible, connected, selected and omitted modules, including omitted changed modules, ignored scripts and priority index gaps. Hints are limited to 128 distinct imports per module and 512 characters per specifier. Truncated priority analysis or an omitted eligible module creates a gap. Existing evidence limits still apply. In particular, the report shows up to 200 source rules and 40 skipped source details with overflow counts in the schedule.
- `performance.cache` distinguishes model, import index and resolved graph hits. `shared` counts repeated snapshot references. `notStored` and `writeFailed` describe missed cache writes. Cache storage limits do not discard analysis already performed. Compare `elapsedMs` and worker `peakRssKiB` alongside coverage. RSS excludes child processes and is sampled before report serialization.

### Choose a budget

| Setting | Default and range |
| --- | --- |
| `--memory-mb` | Worker V8 old-space limit, 96–1,536 MiB. Defaults to a quarter of detected memory, clamped to 96–384 MiB. |
| `--max-modules` | Request 1–12,000 source modules, default 3,000. The worker selects at most 3,000 per 384 MiB of old space, scaled proportionally. |
| `--timeout-ms` | 1–600,000 ms, default 60,000. Includes the worker queue. Use Ctrl+C to cancel. |

To extend a partial scan, use `--max-modules 12000 --memory-mb 1536` on a host with enough free memory. Check omitted files and gaps again. Neither flag alone increases the default module ceiling. Standard audits retain the 3,000-module ceiling. When that ceiling would omit modules, RC.3 first ranks changed paths and connected imports using a separate bounded index (16 MB, 20,000 files, 50,000 edges). A priority hint cannot establish a finding. Omitted modules still leave a gap.

At 384 MiB and above, the default analysis budget reads up to 32 MB of unique blobs per merge base, with a separate 16 MB scheduling index covering up to 20,000 modules and 50,000 resolved links. Python batches contain at most 400 inputs. Cache and report limits are 12 MB and 16 MB. These budgets scale down proportionally below 384 MiB. Inspect `performance.limits` for exact values. The V8 setting bounds old space only. Native allocations, Git, Python, output buffers and retained batch results need additional memory. Use OS limits for a hard process-tree ceiling.

The package exports asynchronous `scan(source, target, options)` and `scanMany([[source, target], ...], options)`. Options are `cwd`, `cacheDir`, `maxModules`, `memoryMb`, `timeoutMs` and an AbortSignal under `signal`. A batch accepts up to 64 pairs and `workers` from 1 through 4. The local scheduler caps concurrent jobs by available CPU and memory, queues up to 64 waiting jobs and preserves input order. Each comparison has its own deadline and returns its own status. Results accumulate in the caller. Use smaller batches for large reports. On POSIX cancellation stops the worker process group. On Windows the worker is stopped directly and child cleanup needs native verification.

Run `npm run benchmark:performance` from the development checkout for [four controlled workloads](../benchmark/performance.mjs). The benchmark compares fresh processes, checks repeatability and measures an edit to one consumer. Timing alone does not measure coverage.

## Repair previews and regression tests

From the development checkout, run `npm run demo:repair` to see a provider limit change from 102 to 106. The [demo](../benchmark/repair.mjs) uses a disposable checkout, applies the preview to a real merge and checks the checkout calculation independently. The repair command itself **never applies a patch**.

### Inspect a patch

Use two local revisions and fresh output paths. The following examples assume a declared `checkout` rule and a feature branch entering main.

```sh
node skills/mergeproof/scripts/cli.mjs repair feature main --rule checkout
node skills/mergeproof/scripts/cli.mjs repair feature main --rule checkout \
  --patch /tmp/checkout.patch --test-out /tmp/mergeproof.test.cjs --output /tmp/preview.json
```

Only committed trees participate. Review the diff against the simulated **merged** tree, identified by `before.tree`. The private Git index and objects disappear at exit. Keep exported patches and reports private. Diff context can reveal nearby values. A file export uses exclusive creation and never overwrites an existing path.

The command selects a failing rule in the unchanged target `.mergeproof.json` policy. Specify `--rule ID` if more than one qualifies. The base and both parents must pass, the clean merge must fail, and there must be exactly one merge base. Supported [contracts](contracts.md) use simple relative JSON files and JSON pointers without selectors.

| Rule | Proposed change |
| --- | --- |
| `lte` | Raise the right limit to the largest observed request. Values must be nonnegative safe integers in decimal integer notation. |
| `subset` | Append missing strings to the right list to accept the requests from all four snapshots. |
| `contains` | Append missing strings to the left list to include the values requested on the right. |

The simulation edits one provider value and preserves surrounding bytes and file mode. It tests the selected requests from all four snapshots against the new provider, then repeats impact and evidence analysis using the same parents. It rejects new finding fingerprints and remaining failed contracts. Check `compatible`, `added`, `failed`, both coverage views and outstanding warnings. This protects the observed requests only. Raising limits or restoring removed entries can undermine intentional business restrictions. Confirm the policy with its owner.

Regular UTF-8 JSON without a BOM is required. Each endpoint document is limited to 256,000 UTF-16 code units and 100 levels of nesting. Duplicate keys, pointers over 1,024 characters, lists over 500 entries and duplicate candidate provider entries are unsupported. Use simple names with letters, digits, underscores and hyphens. Filenames also allow internal dots.

### Generate and run a regression

Choose `--runner node` (default), `jest`, `vitest`, `pytest`, `unittest` or `phpunit`. Use `--test-out FILE` to write the generated source, or inspect `test.code` in JSON. The test reads the merged application's JSON files directly from the project root. Endpoint paths, pointer segments and the optional adapter path are encoded as a base64 JSON record so repository text stays data. The test runs independently of MergeProof.

To exercise application behavior, supply a reviewed synchronous `--adapter FILE` tracked in each snapshot. It receives one request value and must return a boolean. The generated assertion requires the application result to agree with the contract. A disagreement cannot verify the repair.

| Runner | Generated filename | Adapter contract |
| --- | --- | --- |
| Node | `mergeproof.test.cjs` | A CommonJS `.cjs` file exports `accepts` |
| Jest, Vitest | `mergeproof.test.js` | Same CommonJS adapter, global test and expect functions |
| pytest, unittest | `test_mergeproof.py` | A `.py` file defines `accepts` |
| PHPUnit | `MergeProofTest.php` | A `.php` file returns a callable |

For example, a tracked `cart.cjs` could expose `exports.accepts = charge => charge <= require('./provider.json').limit`. Review the test, adapter, other project code, tracked data, local Docker socket and image before enabling execution. Set `MP_NODE` to the reviewed plain Node image ID for the following example, or pass an explicit `--image`.

```sh
node skills/mergeproof/scripts/cli.mjs repair feature main --rule checkout \
  --adapter cart.cjs --runner node --verify --repeat 2 --json
```

Only `--verify` runs the generated test. The [Docker isolation and runner requirements](runtime.md#runner-selection) apply. Repair verification needs a local Unix Docker socket without a DOCKER_CONTEXT override. Jest, Vitest, pytest and PHPUnit require a reviewed local `--image` pinned by digest or SHA-256 ID. The same temporary test overlays each snapshot. Each attempt gets a fresh container. Choose two (default) or three attempts. The generated test records the assertion outcome in a temporary marker. Both the marker and framework exit status must agree. Setup errors and missing markers are inconclusive. This check cannot authenticate malicious code.

| Status | Meaning |
| --- | --- |
| `preview` | Static checks permit review. No application test ran. |
| `verified` | All attempts passed on the base and both parents, failed on the candidate and passed on the repair. Check whether an application adapter was included. |
| `rejected` | A regression, unresolved contract or different stable outcome blocks the proposal. |
| `unstable` or `incomplete` | Attempts differ or coverage is insufficient. Inspect `runtime.attempts` and gaps. |

Only preview and verified states allow `--patch` export. JSON retains the simulated diff for diagnosis. Exit 0 includes REVIEW, 1 indicates a rejected proposal and 3 indicates incomplete evidence or error. No outcome authorizes changing a branch or deploying the result.

### Optional model assistance

Model calls are off by default. Use a trusted OpenAI-compatible chat completions endpoint. The following example uses a local server you have already started and a model name you have selected.

```sh
node skills/mergeproof/scripts/cli.mjs repair feature main --rule checkout \
  --ai-url http://127.0.0.1:11434/v1/chat/completions --model "$MODEL" --share-repair
```

The URL, model and explicit sharing flag are all required. Loopback IPs are 127.0.0.1 and ::1. Other endpoints require HTTPS and `--allow-remote`. Only `--use-api-key` sends MERGEPROOF_AI_KEY as a bearer token. Check the destination before using it. URLs cannot contain credentials, query strings or fragments. Redirects are refused. The request has a 30-second deadline and a 64 KiB response limit.

The request sends the model name, fixed instructions, operator and either the current, minimum and maximum limits or current and proposed list counts. Business limits can be sensitive. Source, filenames, rule identifiers, diffs and list contents stay local. For numeric rules the response must contain a JSON explanation and an integer `capacity` between the required minimum and largest observed limit. List repairs accept an explanation only. Treat all returned text as untrusted. Model code and arbitrary edits are refused. The CLI rechecks pinned revisions and simulates the proposal again. Execution still requires `--verify`.

The asynchronous package export is `await repair(source, target, {cwd, rule, runner, adapter, verify, repeat, image, ai})`. Omit unneeded options. The optional `ai` object accepts `url`, `model`, `share: true`, `allowRemote` and `useKey`.

## Parallel changes and merge order

Run the development CLI in a full local clone. Choose the intended target explicitly when your current checkout is a feature branch. These examples use local branch names and a previously fetched pull request head.

```sh
node skills/mergeproof/scripts/cli.mjs matrix price units cap --target main --max-size 3 --json
node skills/mergeproof/scripts/cli.mjs stack schema pr:42 client --target main --limit 12
node skills/mergeproof/scripts/cli.mjs worktrees --target main --json
node skills/mergeproof/scripts/cli.mjs watch --target main --interval 2000 --count 3 --json
```

Run `npm run demo:parallel` in the development checkout for a self-contained example. Every pair passes. Combining a price of 12 with two units and a payment limit of 20 blocks all six three-branch orders. The [demo](../benchmark/parallel.mjs) compares every simulated tree to a real merge in a disposable repository and checks the arithmetic independently.

### Choose a comparison

- `matrix` checks both orders of each pair among two to six distinct local commits. Raise `--max-size` from 2 through 6 to add larger subsets. The report lists larger sets outside the scope under `excluded`.
- `stack` takes one to six revisions in intended order. Read `requested` first. Other permutations of the same list are alternatives. Ancestry suggests prerequisites, including in stacked PRs. A child merged first can silently include its parent. A reversed prerequisite triggers review.
- Both commands use committed snapshots only. The target defaults to HEAD. `pr:42` resolves local `refs/pull/42/head`. Confirm freshness separately. No network fetch, PR metadata, rebase, squash or merge queue is involved.
- `worktrees` inventories registered checkouts including detached and locked ones. It tests each active snapshot against the target, then combinations as in matrix. A snapshot already contained in the target is skipped. No active inputs gives REVIEW when the inventory is complete. A worktree represents a stream of edits. Multiple people or agents in one checkout cannot be distinguished.
- `watch` repeats that scan after each interval, by default 2,000 ms after completion. Use 100–3,600,000 ms, `--once`, `--count 1..100000` or Ctrl+C. JSON is one object per line. The first sample has `changed: true`. Later samples compare target, inventory, captured snapshots and scan gaps. Polling can miss transient edits. Exit status follows the last sample.

### Read the results

Each trial starts from the pinned target. MergeProof simulates each prefix, including fast-forwards, and retains both parents of synthetic merges. It uses the original target's policy throughout, with evidence and impact analysis enabled. The commands accept `--suppress` and `--block-on-review`. They perform static checks only. For a fresh JSON export use `--output FILE` outside the repository except in watch mode. Keep reports private. They may include absolute paths, filenames and details from source files.

- `interactions` lists edits to the same path and shared dependencies reachable from different edits. Links are pooled across inspected candidate views. Verify each relationship in the intended combination. Connections can span mutually exclusive versions, and unsupported or untested paths may be missing.
- Follow each order's step IDs into `steps` for candidate trees, findings, fingerprints, conflicts and coverage. A later repair cannot erase a blocked prefix. A conflict or unavailable candidate stops that order. Its remaining inputs appear in `unattempted`. Synthetic commit IDs are temporary.
- Matrix and worktrees report the worst attempted verdict. Stack uses the requested order. Different completed trees require review. A coverage gap or exhausted order budget gives INCOMPLETE unless BLOCK or CONFLICT takes precedence. Check step coverage even for a block. Exit codes are 0 for PASS or REVIEW, 1 for BLOCK, 2 for CONFLICT and 3 for INCOMPLETE or error.
- `recommended` prefers tested, ancestry-respecting orders with PASS, then REVIEW with fewer active observations. Inspect all warnings. No recommendation is made for divergent trees, inventory or revision gaps, or a group with no eligible completion. A suggestion covers the tested prefixes only. It cannot establish that untested orders are safe or that production behavior is correct.

### Scope and resource limits

`--limit` allows 1–128 ordered trials per scan, default 32. Each selected group gets a first attempt before any group gets a second. `untested` lists remaining orders per group. Repeated identical steps reuse results within the scan. Shared analysis takes at most 3,000 changed paths per input and 10,000 dependency links. Steps show up to 100 grouped findings with the count omitted. All findings contribute to decisions.

Worktree mode scans at most 16 registrations and compares up to six active snapshots. It records staged and unstaged paths separately and models the final files on disk, including deletions. The staged version of a partially staged file is not a separate trial. Nonignored untracked names are listed up to 300 per checkout. Contents are excluded with a gap unless you opt in with `--include-untracked`. Review these names first. Ignored untracked files stay excluded.

Snapshots use private indexes and temporary Git objects. Limits per checkout are 300 changed paths, 4,000,000 bytes per regular file and 16,000,000 bytes total. Edited links, unresolved or split indexes, sparse or assumed-unchanged entries, unavailable checkouts and limit overruns can prevent capture. Submodule worktrees are excluded. File bytes are read without project clean filters. Verify checkout conversions, file modes and custom merge drivers separately. A second inventory checks for movement. Concurrent edits can still race the scan. Use trusted local checkouts and repeat on quiet, committed revisions before integration.

The package API exports `matrix(refs, options)`, `stack(refs, options)`, `worktrees(options)` and the async iterator `watch(options)`. Options include `cwd`, `target`, `limit` and `policy`. Use `maxSize` outside stack, `includeUntracked` for local scans and `interval`, `count` or an AbortSignal under `signal` for watch.

## Business rules and counterexamples

Run `node skills/mergeproof/scripts/cli.mjs demo --evidence --counterexamples` to see the charge of 106 exceed the new limit of 102. The option includes discovery and can expose numeric configuration values. See [business rules](contracts.md#business-rules-in-040-alpha2) for cross-file constraints, an exact payment example, supported input domains and three optional property checks.

## Framework checks and extensions

See [framework rules, trusted checks and generated tests](extensions.md), the [19-project replay](../benchmark/frameworks/README.md) and the [offline explorer](../benchmark/explorer.html).

## Python calls and registries

Python audits now compare keyword names, keyword-only requirements, defaults, positional-only parameters, extra positional arguments and duplicate bindings. The call-keyword and call-arity findings remain advisory. A new-consumer origin indicates one parent had no such requirement and the other passed. Dynamic unpacking, decorators, runtime rebinding and complex scopes need manual inspection. The [independent checks](../benchmark/registry/README.md) explain how argument binding and registry collisions were tested.

## Running locally

Requires Git 2.38+, Node 20+ and Python 3.9+ for Python analysis. The packaged CLI has no runtime npm dependencies.

```sh
git clone --branch feature/v0.4.0 https://github.com/Moeeryani/mergeproof.git
cd mergeproof
node skills/mergeproof/scripts/cli.mjs demo --html /tmp/checkout.html
npm test
npm pack
```

Install the tarball into a temporary prefix to test the packaged CLI. Choose a fresh output path for every export. The demo creates a temporary Git repository, simulates an over-limit checkout and checks a repair using static analysis. It leaves the caller's repository alone.

## Review a feature branch

```sh
mergeproof doctor --json
mergeproof
mergeproof discover HEAD origin/main --json
mergeproof graph HEAD origin/main --dot /tmp/impact.dot
mergeproof audit HEAD origin/main --deep --html /tmp/review.html --sarif /tmp/review.sarif
```

No arguments select a deep review of HEAD against the local origin default, conventional main or master ref, or trunk. The CLI never fetches those refs. Verify freshness and specify both revisions when the direction matters. Doctor inventories committed files, project markers, tool availability and a sample of up to 30 package manifests. Framework names are hints. The HTML report has local filtering and a dependency explorer with distances from the selected module. Export DOT for graphs beyond 100 neighbors in either direction. The JSON priority summarizes the verdict and signals. It cannot predict the likelihood of a defect.

## Understand a finding

Look for `states` in base, target, source, candidate order. A combined-only source constraint requires passing parents and a failing candidate. An existing incoming failure means the source already violated the constraint. Unknown indicates missing evidence. A new consumer may have no requirement in an earlier snapshot. Inferred source findings are advisory. Review the actual scopes, aliases, execution paths, data types and boundary conditions.

- JavaScript and TypeScript use bundled Babel syntax trees. Python uses an isolated standard-library parser over stdin. They inspect direct imports, selected re-exports, required positional arguments, literal object or dictionary returns, and comparisons between named constants in assertions or throwing guards.
- JavaScript and TypeScript throw guards can compare named values, module-level constant getters and simple one-argument wrappers. RC.3 follows numeric aliases, unary signs, addition, subtraction, multiplication, division, remainder, two-argument `Math.min` and `Math.max`, single-argument `Math.abs`, `ceil`, `floor`, `round` and `trunc`, and conditional expressions with an ordered numeric comparison. Inline arithmetic needs known module bindings. Numeric operands follow JavaScript floating-point semantics. Division by zero and non-finite intermediate values remain unresolved in recognized getters. Decimal rounding libraries may differ from scaled `Math.round`. A wrapper may call another imported constant wrapper. Each revision uses its own definitions. No project code runs. The model assumes standard built-ins and initialized, immutable numeric inputs. It does not model initialization order or external mutations. A local Math binding or other uses of Math in that module can prevent verification.
- A cap is evaluated before testing the guard. For example, `Math.min(n, 20)` can still exceed a hard limit of 15. Dynamic or impure getter bodies, cycles, unsupported expressions and shadowed getter calls leave recognized comparisons unresolved. Method calls, local functions and unrecognized guards can remain outside the analysis. RC.3 rebuilds older scan caches.
- Standard audits use at most 3,000 relevant modules and skip files over 4,000,000 characters for JavaScript/TypeScript or 500,000 for Python. Above 350 modules per language group it prefilters likely importers. Graph reachability is limited to the extracted edges. Some dynamic imports, scope shadowing, decorators, generated code, package exports, indirect returns and unchanged dependencies can be missed or misinterpreted. Up to 200 inferred guards are displayed. Inspect gaps and skipped counts.
- The experimental Go/PHP check matches a removed exported JSON tag against a new PHP key access on the other branch. SQL checks simple unquoted DROP COLUMN and SELECT statements for the same table and column. These are low-confidence lexical matches in up to 300 changed files. Check service ownership, comments, database identity and migration order manually.
- Data rule promotion still requires explicit review. The policy exporter handles supported data selectors only.

## Capture a regression

```sh
mergeproof audit HEAD origin/main --deep --generate-tests /tmp/merge-regression.test.mjs
node --test /tmp/merge-regression.test.mjs
```

Run from the clean repository root. The generated Node test rechecks committed HEAD against the pinned target and fails on unresolved evidence or recurrence of the selected rule and path. It needs an installed matching CLI on PATH or an absolute MERGEPROOF_BIN. If keeping it inside the project, review and commit it first. Verify a failure before fixing, commit the repair and rerun. Add an application-level assertion separately. A file rename or removal of the guard can invalidate this check.

## Integrations

- For the read-only MCP stdio server, set the command to node, pass the absolute path to skills/mergeproof/scripts/mcp.mjs, and set the working directory to one trusted checkout. Tools are doctor, audit and graph. The latter two require source and target. Results can include private paths. Only connect clients authorized to see this checkout.
- The composite GitHub Action in action.yml needs Node 20+, complete history, and explicit source and target SHAs. Use a reviewed pinned action commit and read-only repository permissions. Use the PR head and base SHA, avoiding the synthetic merge ref. The step writes a job summary and temporary SARIF. It sends no comments.
- The optional integrations/ci templates expect the reviewed CLI on PATH. Verify ref availability and credential scope before using on forked PRs. Inspect the pre-push example before installing manually. It checks updates to existing branches against their remote tip and skips new branches and deletions.
- Open integrations/vscode as an extension development folder and launch an Extension Development Host with a single trusted checkout. The command “MergeProof: Review Current Branch” uses the installed CLI. The command has been exercised in the VS Code extension host with a trusted synthetic checkout. Use “MergeProof: Show Evidence in Problems” to display active findings for a clean local checkout. Target edits and unsafe paths remain in Output. Use “MergeProof: Clear Diagnostics” after a branch switch. See the [editor instructions](../integrations/vscode/README.md).

See [runtime isolation](runtime.md) for explicit test execution and [the benchmark](../benchmark/bench/README.md) for evidence and limitations.

## Multiple ancestors and analysis scope in 0.3.1-beta.2

Git computes the candidate through merge-tree with its normal recursive base handling. For two to eight best common ancestors MergeProof independently compares the same parents and candidate against each real ancestor. The aggregate uses the most restrictive verdict and keeps distinct evidence. JSON mergeBases and baseReports contain every view. The compatibility base is the first sorted SHA. Single-view fields such as discovery, graph and runtime summaries describe that view. Inspect observedAgainst on each finding before assigning causality. Optional runtime and custom checks run once per base, so their cost scales with the number of bases.

Source analysis distinguishes parsed modules, skipped modules, test or template inputs and sources with recovered parser diagnostics. Inspect semantic.nonModules and semantic.diagnostics in JSON. A formatter input needs a matching test harness. Server templates, compiler samples with configuration and translation inputs are recognized when they cannot parse as ordinary modules. These classifications are heuristic. They do not validate template rendering or execute fixtures. Recovered declaration and TSX diagnostics are visible and excluded from contract inference. An ordinary parse failure remains a coverage gap. The 4 MB per-blob and 32 MB aggregate Git read budgets still apply. Python parsing runs in batches of up to 400 source versions.

For historical Python code, the parser retries up to 32 explicitly diagnosed Python 2 print statements that start with string literals. It retains their operand expressions and line numbers and records semantic.legacyPrint. This is limited static recovery. Review dialect differences manually. Other parse failures still count as gaps.

## Evidence mode

The release candidate retains 0.3 verdict rules for ordinary audit commands. Use the source CLI on this branch. Existing integrations can opt in one consumer at a time.

```sh
node skills/mergeproof/scripts/cli.mjs demo --evidence --json
node skills/mergeproof/scripts/cli.mjs audit feature main --deep --evidence
node skills/mergeproof/scripts/cli.mjs audit feature main --deep --evidence --block-on-review
```

The checkout demo has two passing parents and a failing candidate. Its inferred guard is an E2 warning. The default evidence policy requests REVIEW. Strict mode returns BLOCK while preserving the warning severity. Check `decision.legacyVerdict` to see what 0.3 would have returned on the same input.

| Order | Result | Exit | Condition |
| --- | --- | --- | --- |
| 1 | CONFLICT | 2 | Git could not form a candidate. Recorded merges use their actual tree even if simulation conflicts |
| 2 | BLOCK | 1 | A blocking finding remains, even when coverage is partial |
| 3 | INCOMPLETE | 3 | Gaps, skipped inputs, parser exclusions, diagnostics, recovered syntax, unresolved candidate guards or a possible source-rule truncation on any base |
| 4 | REVIEW or BLOCK | 0 or 1 | Active warnings remain. Use `--block-on-review` to block on these |
| 5 | PASS | 0 | No active findings and no reported limitations in the selected automated checks |

An inspection error still exits 3. Always read the verdict and coverage before automating a decision. A shallow repository cannot be inspected. Standard mode omits deep analysis. Runtime execution is still opt-in. PASS carries no assurance about unchecked behavior, the manual checklist or the underlying business requirements.

### Inspect the decision

`decision.coverage.views` reports every ancestor, count of gaps, parsed versions, skipped and excluded inputs, diagnostic and recovery counts, discovery skips, unresolved candidate guards, possible display cap, probe count and runtime status. An [unverified cross-service pagination mismatch](discovery.md) also creates a gap. Its arithmetic remains visible in discovery. Resolve the destination and enforcement behavior before declaring a hard policy. A null parsed count means source analysis did not run. At 200 retained source rules the report conservatively flags the cap. Inspect raw per-base details for affected files.

`decision.signals` groups exact duplicate findings. Each signal has a severity, evidence grade, attribution, suppression status, fingerprint and zero-based indices into the unchanged findings array. Evidence grades describe the observation available, with no probability or accuracy implied.

| Grade | Observation |
| --- | --- |
| E0 | Snapshot states are present but cannot be classified |
| E1 | Advisory observation without a four-snapshot predicate |
| E2 | A structural marker or route removal, or a classified inferred predicate |
| E3 | A declared or trusted check with matching states, or an isolated runtime observation |
| E4 | The same isolated test gave consistent results in at least two attempts per snapshot |

`decision.comparisons` includes passing and failed declared checks, trusted probes, retained source guards, inferred suggestions and runtime states. For a fixed predicate, compare base, target, source and candidate. A failing candidate after two passing parents is merge-induced if the base passed, or reintroduced if the base failed. One failing parent and a failing candidate gives target-specific or source-specific. Two failing parents and a failing candidate give pre-existing if the base failed or both-parents otherwise. With a passing candidate, failing parents are masked, an isolated base failure is resolved, and four passes are passing. Missing required values count as violations. Unavailable or unsupported observations stay unknown. These patterns describe outcomes and cannot establish a shared root cause.

For environment comparisons, call `compareEnvironments(first, second)` on reports with identical commits, base, candidate tree, runner and test but distinct pinned images. Require repeatable binary outcomes across all snapshots. A difference returns environment-dependent, agreement returns consistent, and insufficient or unstable evidence returns unknown. A result can reflect missing dependencies. Compare each base separately for multiple ancestors.

### Policy and migration

After reviewing a warning, supply its exact 64-character fingerprint with `--evidence --suppress HASH`. Repeat that flag for additional warnings. No wildcard, repository-provided suppression or suppression of a blocking finding is accepted. Suppression changes the decision only. JSON retains all findings, SARIF records grouped signals and external suppressions, and raw annotations and regression generation retain the original findings. A PASS may include explicitly suppressed warnings.

Fingerprints use SHA-256 over a version prefix and sorted finding fields, excluding ancestor membership. Commit IDs alone do not invalidate them. Changes to locations, text or observed states can change them. Limit reuse to the same project and recheck suppression reasons on every upgrade.

```js
import { audit, evaluate } from "./skills/mergeproof/scripts/audit.mjs";
const report = audit("feature", "main", { deep: true, evidence: true });
const strict = evaluate(report, { blockOnReview: true, suppress: [] });
console.log(report.verdict, strict.verdict, strict.decision.coverage);
```

The API also accepts `policy` alongside `evidence: true`. Re-evaluation uses the supplied observations without rerunning repository code. Only evaluate reports from trusted callers. The MCP audit and original editor command retain their legacy defaults. The new editor evidence command uses impact analysis and evidence mode.

## Semantic dependency graph

Use `graph`, `--dot` or `audit --impact` to add cross-language links to deep analysis. The API option is `impact: true`. The MCP graph tool includes these links. Ordinary audits and `--deep` alone retain their previous scope. Versions of MergeProof before alpha.3 do not recognize `--impact`.

```sh
node skills/mergeproof/scripts/cli.mjs graph feature main --evidence --html impact.html --dot impact.dot --output impact.json
node skills/mergeproof/scripts/cli.mjs audit feature main --impact --evidence --json
npm run demo:impact -- example.html
```

The demo creates a disposable Git history. The target starts reading email and the source renames the column to contact. The TypeScript caller is unchanged. SQLite checks the fixed synthetic SQL on the base, each parent, the actual merge and a repair. A compatible SELECT clears the consumer mismatch. The column rename remains a separate review prompt. Normal audits only read committed snapshots.

In the offline **Impact explorer**, select db/002_contact.sql. **Used by** leads to backend/users.py, then frontend/profile.ts at distance two. **Depends on** leads to the earlier migration. Select a file to move the focus, or choose a relationship to restrict traversal. The first path found is shown for each reachable file. Use **All links** to inspect other relationships. Each direction shows up to 100 neighbors. The table and DOT export include all retained edges.

### What the graph checks

| Area | Static evidence |
| --- | --- |
| REST and OpenAPI | Literal root-relative fetch and axios calls, Express, Flask and FastAPI registrations, API method and path pairs. A path variable consumes one segment. Exact routes take priority. Compares simple JSON writes and typed axios responses against JSON bodies for 200 or 201 responses. |
| JSON Schema | Files named schema.json, *.schema.json or corresponding YAML and hyphenated names, definitions, $defs and OpenAPI components. Follows local $ref links in the Git tree. Compares direct property names, types, required flags and enum choices. |
| GraphQL | Parses .graphql and .gql documents with the bundled GraphQL.js parser. Resolves nested selections by field name across files, including aliases and default query, mutation and subscription roots. Fragments and custom roots require separate review. |
| TypeScript and named functions | Simple interface and object type declarations, typed literal writes, direct field reads, enum assignments and relative imports. Tracks named JS/TS function exports and Python from-import calls. One removal and one addition in a file suggest a possible function rename. |
| SQL and Prisma | Applies simple CREATE TABLE, ALTER TABLE and DROP TABLE statements in lexicographic filename order. Links unqualified SELECT columns in SQL and literal query or execute calls to the table. Prisma supports line-oriented models, enum members, scalar fields, @map, @@map and common prisma.model operations with literal select fields. |
| Environment and events | Links tracked .env variants by key to process.env, import.meta.env, os.getenv, os.environ and Prisma env reads. Only keys are reported. Matches literal emit/publish topics to on/once/subscribe consumers and compares simple object keys. |
| Protocol Buffers and gRPC | Flat messages, field types and numbers, enum numbers and service method signatures. Resolves package-qualified request and response types. Links literal low-level makeUnaryRequest and streaming request paths to methods. Nested blocks and custom method options require manual inspection. |

### Interpreting a link

Edges point from consumers to providers. Each can carry a contract symbol, source line and producer line. A missing link marked `missing: true` points to a former provider. `impact.affected` lists unchanged files reachable from edits by following consumer links. `impact.changes` summarizes declaration changes relative to the target. An extra optional field is recorded without automatically producing a warning. A missing or extra field in a closed write, a type mismatch, an enum reassignment, a removed dependency or an equivalent path can prompt review. The graph adds advisory findings. The existing target rules, OpenAPI checks and strict evidence policy retain their own blocking behavior.

`impact.checks` compares each observed consumer obligation or declaration change across four trees. A consumer obligation passes on a snapshot that does not use the field. A missing provider is reported when there is evidence of that provider in another view. A prior mismatch on one field cannot suppress a new violation on another. A candidate issue already present on the target remains in the checks. Renames are hypotheses. Confirm them against history.

Treat `impact.unmatched` as a count of references without enough local provider evidence. External services, runtime injection, aliases, dynamic paths, generated clients and incomplete type information can leave relationships unlinked. Static matches can also connect unrelated services with identical names. Verify router mounting, event buses, type narrowing, imports, SQL dialect and migration order with the application's own tests. A scoped PASS does not certify these assumptions. Keep reports private because paths, symbols, environment names and route segments may be sensitive.

Impact analysis prioritizes changed modules and documents. It uses the shared Git read budget and indexes up to 3,000 modules by default and 1,000 contract documents, with a 500,000-character document limit. Each view allows 20,000 facts, 5,000 script facts per version, 1,000 fields per fact, 100 providers per use and a 500,000-unit matching budget. GraphQL parsing allows 30,000 tokens per document and 32 nested selection levels. Check gaps for ambiguous matches, invalid inputs and truncations. Each report retains up to 10,000 unique edges, 5,000 comparisons and 50 changes per declaration. For multiple ancestors inspect each baseReports entry.


## Interpreting impact coverage

Run `audit SOURCE TARGET --deep --impact --evidence --brief` to check contracts affected by the incoming delta. The impact gate uses changed paths and their reachable consumers. A candidate with changes, no findings and no applicable evidence returns INCOMPLETE even when unrelated comparisons succeeded. Explicit contract probes, traced pagination consumers, checked return fields and source constraints can independently supply scoped evidence. See `impact.applicable`, `impact.supportedBy`, `impact.insufficient` and `impact.manualReview`. A passing check confirms only its own predicate. A documentation-only change may have no applicable contract.

Event matching for runtime listeners excludes emitters in recognized test, spec and mock paths. The path convention is heuristic. It does not prove the identity of an external event source. Multiple remaining providers still require review. CommonJS checks cover local literal require paths, direct properties and destructuring against statically declared properties. Dynamic resolution, nonstandard package entry points and runtime mutation require separate checks. Discovery reports invalid removed base documents explicitly. Rebuild any persistent parser cache after updating.

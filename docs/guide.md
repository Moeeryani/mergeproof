# MergeProof 0.3.0

## Framework checks and extensions

See [framework rules, trusted checks and generated tests](extensions.md), the [19-project replay](../benchmark/frameworks/README.md) and the [offline explorer](../benchmark/explorer.html).

## Python calls and registries

Python audits now compare keyword names, keyword-only requirements, defaults, positional-only parameters, extra positional arguments and duplicate bindings. The call-keyword and call-arity findings remain advisory. A new-consumer origin indicates one parent had no such requirement and the other passed. Dynamic unpacking, decorators, runtime rebinding and complex scopes need manual inspection. The [independent checks](../benchmark/registry/README.md) explain how argument binding and registry collisions were tested.

## Running locally

Requires Git 2.38+, Node 20+ and Python 3.9+ for Python analysis. The packaged CLI has no runtime npm dependencies.

```sh
git clone --branch v0.3.0 https://github.com/Moeeryani/mergeproof.git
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
- Analysis uses at most 3,000 relevant modules and skips files over 4,000,000 characters for JavaScript/TypeScript or 500,000 for Python. Above 350 modules per language group it prefilters likely importers. Graph reachability is limited to the extracted edges. Some dynamic imports, scope shadowing, decorators, generated code, package exports, indirect returns and unchanged dependencies can be missed or misinterpreted. Up to 200 inferred guards are displayed. Inspect gaps and skipped counts.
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
- Open integrations/vscode as an extension development folder and launch an Extension Development Host with a single trusted checkout. The command “MergeProof: Review Current Branch” uses the installed CLI. The command has been exercised in the VS Code extension host with a trusted synthetic checkout. Marketplace packaging is separate.

See [runtime isolation](runtime.md) for explicit test execution and [the benchmark](../benchmark/bench/README.md) for evidence and limitations.

## Multiple ancestors and analysis scope in 0.3.1-beta.2

Git computes the candidate through merge-tree with its normal recursive base handling. For two to eight best common ancestors MergeProof independently compares the same parents and candidate against each real ancestor. The aggregate uses the most restrictive verdict and keeps distinct evidence. JSON mergeBases and baseReports contain every view. The compatibility base is the first sorted SHA. Single-view fields such as discovery, graph and runtime summaries describe that view. Inspect observedAgainst on each finding before assigning causality. Optional runtime and custom checks run once per base, so their cost scales with the number of bases.

Source analysis distinguishes parsed modules, skipped modules, test or template inputs and sources with recovered parser diagnostics. Inspect semantic.nonModules and semantic.diagnostics in JSON. A formatter input needs a matching test harness. Server templates, compiler samples with configuration and translation inputs are recognized when they cannot parse as ordinary modules. These classifications are heuristic. They do not validate template rendering or execute fixtures. Recovered declaration and TSX diagnostics are visible and excluded from contract inference. An ordinary parse failure remains a coverage gap. The 4 MB per-blob and 32 MB aggregate Git read budgets still apply. Python parsing runs in batches of up to 400 source versions.

For historical Python code, the parser retries up to 32 explicitly diagnosed Python 2 print statements that start with string literals. It retains their operand expressions and line numbers and records semantic.legacyPrint. This is limited static recovery. Review dialect differences manually. Other parse failures still count as gaps.

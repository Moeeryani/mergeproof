# MergeProof 0.4.0-alpha.3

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

## Evidence mode

The alpha keeps the 0.3 verdict rules by default. Use the source CLI on this branch. Existing integrations can opt in one consumer at a time.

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

`decision.coverage.views` reports every ancestor, count of gaps, parsed versions, skipped and excluded inputs, diagnostic and recovery counts, discovery skips, unresolved candidate guards, possible display cap, probe count and runtime status. A null parsed count means source analysis did not run. At 200 retained source rules the report conservatively flags the cap. Inspect raw per-base details for affected files.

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

The API also accepts `policy` alongside `evidence: true`. Re-evaluation uses the supplied observations without rerunning repository code. Only evaluate reports from trusted callers. MCP, the editor and existing CI integrations keep the legacy default.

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

Impact analysis prioritizes changed modules and documents. It uses the shared Git read budget and indexes up to 3,000 modules and 1,000 contract documents, with a 500,000-character document limit. Each view allows 20,000 facts, 5,000 script facts per version, 1,000 fields per fact, 100 providers per use and a 500,000-unit matching budget. GraphQL parsing allows 30,000 tokens per document and 32 nested selection levels. Check gaps for ambiguous matches, invalid inputs and truncations. Each report retains up to 10,000 unique edges, 5,000 comparisons and 50 changes per declaration. For multiple ancestors inspect each baseReports entry.

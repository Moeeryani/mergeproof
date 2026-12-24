# MergeProof

**Git says your branches merge cleanly. MergeProof checks whether they still work together.** Run locally as a CLI or use the agent skill for a deeper review.

## Try the checkout demo

With Node.js 20+ and Git 2.38+, run this in an empty folder.

```sh
npx --yes @moeeryani/mergeproof@0.4.0 demo --evidence --counterexamples --html checkout.html
```

Open `checkout.html` locally. Expect **REVIEW** with zero Git conflicts. Each branch passes alone, but together the charge exceeds the limit by 4. The tool infers the rule from source code. Confirm it before blocking a merge.

Try the [interactive example](docs/index.html) locally. Raise the limit to 106. The same rule now passes at equality. This slider illustrates the rule without rerunning the CLI.

[العربية](README.ar.md) · [Install](#install-mergeproof) · [Read the report](docs/guide.md#guided-review-and-reports)

## Explore v0.4.0

Run the npm scripts below from a source checkout.

**MergeProof v0.4.0.** Windows x64 verification passed. Linux, macOS, Docker and independent accuracy validation remain open. [Release notes and remaining checks](https://github.com/Moeeryani/mergeproof/releases/tag/v0.4.0). Download the [offline playground](examples/playground/index.html) and open it locally. Run `npm run playground -- checkout` to reproduce the first example. The [handbook](docs/handbook.md) covers migration, architecture, detectors, trusted plugins and troubleshooting. See the [voluntary beta protocol](docs/beta.md) for local validation.

Explore [MergeProof Bench](benchmark/mergeproof-bench/README.md) and the [offline dashboard](benchmark/mergeproof-bench/index.html). From this checkout run `npm run benchmark:verify` to reproduce the scorecard from local observations. The results separate structural changes, upstream repairs and hypothetical merges.

Run `node skills/mergeproof/scripts/cli.mjs setup --brief` from a checkout to choose revisions interactively. See the [report guide](docs/guide.md#guided-review-and-reports), [editor commands](integrations/vscode/README.md) and [agent configuration](docs/guide.md#local-agent-connections).

Trace a frontend request to a backend handler and a SQL migration with the [impact explorer](docs/guide.md#semantic-dependency-graph). Run `npm run demo:impact -- impact.html` for a temporary Git merge checked against SQLite.

Use [incremental scans](docs/guide.md#incremental-scans-and-resource-limits) with `node skills/mergeproof/scripts/cli.mjs scan feature main`. Review changed dependencies first, limit work and see which modules were omitted. Persistent caching is opt-in. Try `npm run benchmark:performance` for four synthetic monorepos.

Run `npm run demo:repair` for an isolated checkout repair. [Preview a patch and generate a regression test](docs/guide.md#repair-previews-and-regression-tests) with `repair SOURCE TARGET`. Executing tests and sharing a summary with an optional model each require explicit opt-in.

Compare [parallel branches, worktrees and merge orders](docs/guide.md#parallel-changes-and-merge-order) with `matrix`, `stack`, `worktrees` and `watch`. Run `npm run demo:parallel` to see a checkout that passes every pairwise check and fails when all three branches merge.

See the guides to [evidence mode](docs/guide.md#evidence-mode) and [business rules](docs/contracts.md#business-rules-in-040-alpha2). Add `--counterexamples` to show numeric inputs that violate supported rules. Keep reports private.

[Release guide](docs/guide.md) · [Framework evidence](benchmark/frameworks/README.md) · [Offline explorer](benchmark/explorer.html) · [Custom checks and generated tests](docs/extensions.md)

[العربية](README.ar.md) · [Release v0.4.0](https://github.com/Moeeryani/mergeproof/releases/tag/v0.4.0) · [Define a rule](docs/contracts.md) · [Benchmark](benchmark/README.md)

![Checkout demo. Both branches pass. Combining a charge of 106 with a limit of 102 breaks checkout.](assets/demo.gif)

One branch raises a charge from 100 to 106. Another lowers the provider limit from 108 to 102 in a different file. Git merges cleanly. Deep mode suggests a rule and shows **which versions passed**. Confirm the rule to make future violations block the recommendation.

| Version | Charge | Limit | Charge ≤ limit |
| --- | ---: | ---: | --- |
| Common ancestor | 100 | 108 | Pass |
| main | 106 | 108 | Pass |
| feature | 100 | 102 | Pass |
| Combined | 106 | 102 | **Fails** |

## Install MergeProof

Requires Node.js 20+ and Git 2.38+. The standalone skill includes the YAML parser. Install the [npm package](https://www.npmjs.com/package/@moeeryani/mergeproof) or try the example in a release checkout.

```sh
npm install -g @moeeryani/mergeproof@0.4.0
mergeproof --version
```

### Run a disposable demo

```sh
git clone --branch v0.4.0 https://github.com/Moeeryani/mergeproof.git
cd mergeproof
npm run demo:discover
```

### Discover a rule in your own repository

```sh
mergeproof audit feature main --discover --suggest candidates.json --html evidence.html
```

Inspect the reason, both JSON pointers and the result for each revision. The draft stays separate from your policy. Read [how discovery works](docs/discovery.md), [the isolated test guide](docs/runtime.md) and the [public repository results](benchmark/PUBLIC.md).

Open [docs/index.html](docs/index.html) locally to experiment with the limit. In a full clone of your own repository, fetch the revisions you intend to compare. Put the incoming branch first.

```sh
mergeproof audit feature main --deep --html report.html --output report.json
```

The CLI reads committed revisions. It uses a disposable Git object store and leaves your branch, index and working files alone. Reports require new filenames. Use an output directory outside your project for sensitive reports.

## Install the agent skill

```sh
npx skills add Moeeryani/mergeproof --skill mergeproof
```

Select your agent and installation scope. Review the [skill](skills/mergeproof/SKILL.md) before installing.

> $mergeproof Audit feature into main in deep mode. Show what breaks only after combining, give file evidence, and identify untested risks. Leave my checkout unchanged.

The skill guides an agent through [40 review checks](skills/mergeproof/references/checks.tsv), including permissions, data migrations, release order and rollback. The CLI leaves these marked unverified for a reviewer. Agent results depend on the model, tools and available evidence.

## What runs automatically?

- Simulate a merge, identify textual conflicts and compare changes from both parents.
- Evaluate [declared rules for JSON and YAML](docs/contracts.md) across four versions. A new violation of a passing target rule blocks the merge recommendation.
- Flag competing Django migration leaves, cross-branch identifier collisions and selected changes to JSON and YAML OpenAPI contracts and local references, package manifests, migration ordering and path casing for review.
- Add `--deep` to discover business rules, inspect relative imports and trace removed TypeScript exports. Heuristics can miss dynamic references or flag custom resolution.
- Use `--json` for stdout or `--changed-contracts` to narrow the text summary.

### Review a GitHub PR locally

Requires authenticated GitHub CLI and the base repository as your verified remote. Example for PR 42 targeting main:

```sh
git fetch origin main refs/pull/42/head
mergeproof pr 42 --deep
```

Add `--draft review.md` for a local Markdown review or `--annotations warnings.txt` for workflow annotations. The CLI reads GitHub metadata twice to detect revision changes. The default is read-only. [Preview GitHub comments and Checks](docs/guide.md#github-review-delivery) locally. Sending either requires an explicit destination and write flag. Forks remain read-only. For an existing two-parent merge commit M, compare the recorded tree with the simulation using:

```sh
mergeproof audit M^2 M^1 --actual M --deep --json
```

| Exit | Meaning |
| --- | --- |
| 0 | REVIEW or, with `--evidence`, PASS within the selected scope. Inspect open checks |
| 1 | BLOCK · a blocking rule, committed conflict markers, removed API route or test regression needs review |
| 2 | CONFLICT · Git needs a resolution |
| 3 | INCOMPLETE or error · inspect gaps or stderr |

**Limits.** A clean audit cannot establish application correctness. Without rules, business constraints require human or agent review. Only the optional `--check` mode executes project code. Validate custom merge drivers, deployment configuration and runtime behavior separately. Shallow history and ambiguous bases are unsupported. Inspection budgets include 4 MB per blob and 32 MB total.

## Evidence and contribution

[Five recorded merges and their repairs](benchmark/SCALE.md) show how independently valid changes split the migration sequence in Saleor, Wagtail and pretix. The same report separates three reconstructed identifier collisions and 24 additional scale checks. In those checks, the largest project contained over 30,000 tracked paths.

[Public repository replay](benchmark/PUBLIC.md) covers historical merges and first-parent updates. A separate paired experiment modifies storefront settings from Shopify Dawn. Both datasets include immutable Git IDs and reproduction commands.


[100 synthetic clean merges](benchmark/README.md) included 64 failures that appeared only after combining passing branches, 16 incoming regressions and 20 safe cases. These fixtures exercise known rules. Real-world detection rates remain unknown.

### Coverage in large repositories

Run `mergeproof audit SOURCE TARGET --deep --impact --evidence --brief --output report.json` with local Git objects. Standalone deep audits read batches again as needed and expand the 3,000-module selection up to 12,000 when heap capacity permits. Changed modules come first, followed by direct and transitive neighbors in the candidate import graph. Explicit scan worker limits still apply.

Read `semantic.moduleCoverage` for eligible path counts and missing paths. A path counts as parsed only when every required snapshot containing it has a model. Import neighbors and affected modules can overlap. Parsing all modules does not verify SQL, runtime behavior or permissions. Check `gaps`, `semantic.skippedFiles`, `discovery.skippedFiles` and `impact.manualReview`. The brief shows five sample items. A missing Git object requires a separate local checkout or fetch.

### SQL coverage

MergeProof tracks basic column shapes across ordered SQL files. It separates named constraints from columns, checks explicit key lists against known tables and keeps schema-qualified names distinct. An unsupported action prevents partial application of a grouped ALTER. Conditional procedures cannot silently replace a table definition. The audit never executes SQL.

Inspect `impact.manualReview` for constraint semantics, trigger controls, defaults, nullability, procedures, calls and row security. A verified column list does not establish that a constraint or policy works. Review unresolved references, dynamic SQL and embedded procedural queries under `gaps`. Files with unresolved statements can also leave impact checks in the `unknown` state.

### Queries inside PostgreSQL routines

The static audit follows a restricted subset of SELECT, EXISTS, SELECT INTO and PERFORM in dollar-quoted routines. It links explicit table reads to known providers, including simple aliases, joins, row variables and selected JSONB iterators. A recorded read points to the enclosing routine's first line. Unsupported writes, nested queries, dynamic SQL, unknown tables and ambiguous names retain coverage gaps. Reads are collected per routine and emitted only after the full supported subset is recognized. Runtime behavior, permissions, trigger row shapes and JSON contents still need independent verification.

### SQL writes

The impact scan checks table and column references in supported INSERT, UPDATE and DELETE statements. This includes explicit VALUES, complete positional rows with a known shape, INSERT SELECT, simple conflict clauses, UPDATE FROM, DELETE USING and selected subqueries. Literal queries in Python and JavaScript or TypeScript can use file-local schema definitions on the same named receiver. This association does not establish connection identity at runtime.

Inspect `impact.manualReview` entries of kind `sql-write` for operation, destination and assigned columns. The statement count differs from the contract check count. A statement can use several tables and several statements can share one check. Column checks do not establish row counts, authorization, conflict outcomes or data integrity. Dynamic SQL and unknown bindings remain gaps. The static audit never executes SQL.

### Optional PostgreSQL evidence

A separate trusted test harness can call `replayPostgres(PGlite, plans)` from `skills/mergeproof/scripts/postgres-replay.mjs` before calling `audit(source, target, { impact: true, evidence: true, postgresReplay: token })` in the same process. Supply a trusted in-memory PGlite constructor and reviewed SQL only. Never load a driver, harness or configuration from an untrusted branch. The CLI does not run this step.

Each plan specifies Git revision IDs in `refs`, ordered `migrations` with `file`, `text` and optional table names in `observe`, optional SQL `probes` and named `variants`. A variant can supply `setup(db)`, alternate migrations in `extra` with a `before` path, `check(db, file, results)` and `finish(db)`. Throw on failure. Return true from check only after asserting the effects of all anonymous blocks or SELECT probes in that file. Missing assertions retain those gaps. Every variant starts in its own database. File text and revision must match, and observed columns must agree across variants.

Inspect `impact.postgresReplay` alongside `impact.manualReview`. Results cover the supplied scenarios only. Stored routine definitions cannot prove future calls. Runtime roles, populated production data and untested branches still require separate verification.

### Source guards

For Python tests below a package root, an explicit local pytest path in the package's `pyproject.toml` supports imports from that package. Separately, a trusted harness can call `probeGuards(specs)` from `scripts/guard-probes.mjs` inside the skill. Each spec supplies refs, exact source text, file, line, operands, operator, input pairs in `cases` and an `accepts` callback that exercises reviewed code outside the scanner. Pass its in-process token to `audit` as `guardEvidence`. Both accepted and rejected inputs must agree with the predicate in every revision. The report retains `staticStates` and lists `guardCases` for tested guards. A passing scenario does not establish correctness for arbitrary inputs.

[Contribute a case](CONTRIBUTING.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [MIT](LICENSE)

The 40 manual checks are a standing checklist. Count them separately from failing comparisons. Impact analysis tracks lexical bindings, interface methods, direct inheritance and literal Omit exclusions. Use the project type checker for named assignments and unresolved inherited members listed in `impact.manualReview`. Static Next.js App Router API handlers, literal FastAPI router prefixes and distinct FastAPI applications are recognized. Dynamic mounts and proxies require runtime confirmation.

### Evidence for checklist items

With `--impact`, inspect `checks[].evidence` in JSON or the last column of the HTML checklist. Observations cover Git overlap and removals, selected comparison counts, changed test and dependency paths, migration number collisions, in-memory replay scope and message catalogs. A changed test path never counts as an executed test. Locale checks compare sibling JSON catalogs under messages, locales or i18n. They cover simple parameter names and leaf keys, with bounded file and key counts. They do not parse full ICU grammar, assess translation quality or render the app.

A trusted external harness can call `await exerciseChecklist(report, plans)` from `skills/mergeproof/scripts/checklist.mjs`. Provide a reviewed callback for each item with `{tree, id, label, run}`. The callback must run against the supplied tree, assert its own coverage and return integer counts for passed, failed and skipped. Any failed, skipped, empty or stale scenario rejects the batch. The returned copy lists successful scenarios under `checks[].scenarios`. Neither observations nor scenario counts change manual status or the verdict. Never import a callback from the audited branch.

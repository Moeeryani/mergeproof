# MergeProof

**Git says your branches merge cleanly. MergeProof checks whether they still work together.** Run locally as a CLI or use the agent skill for a deeper review.

**v0.4.0-rc.7 · Unpublished candidate.** Features and public interfaces are frozen for local verification. [Release notes and remaining checks](docs/verification/v0.4.0-rc.7.md). Download the [offline playground](examples/playground/index.html) and open it locally. Run `npm run playground -- checkout` to reproduce the first example. The [handbook](docs/handbook.md) covers migration, architecture, detectors, trusted plugins and troubleshooting. See the [voluntary beta protocol](docs/beta.md) for local validation.

Explore [MergeProof Bench](benchmark/mergeproof-bench/README.md) and the [offline dashboard](benchmark/mergeproof-bench/index.html). From this checkout run `npm run benchmark:verify` to reproduce the scorecard from local observations. The results separate structural changes, upstream repairs and hypothetical merges.

Run `node skills/mergeproof/scripts/cli.mjs setup --brief` from a checkout to choose revisions interactively. See the [report guide](docs/guide.md#guided-review-and-reports), [editor commands](integrations/vscode/README.md) and [agent configuration](docs/guide.md#local-agent-connections).

Trace a frontend request to a backend handler and a SQL migration with the [impact explorer](docs/guide.md#semantic-dependency-graph). Run `npm run demo:impact -- impact.html` for a temporary Git merge checked against SQLite.

Use [incremental scans](docs/guide.md#incremental-scans-and-resource-limits) with `node skills/mergeproof/scripts/cli.mjs scan feature main`. Review changed dependencies first, limit work and see which modules were omitted. Persistent caching is opt-in. Try `npm run benchmark:performance` for four synthetic monorepos.

Run `npm run demo:repair` for an isolated checkout repair. [Preview a patch and generate a regression test](docs/guide.md#repair-previews-and-regression-tests) with `repair SOURCE TARGET`. Executing tests and sharing a summary with an optional model each require explicit opt-in.

Compare [parallel branches, worktrees and merge orders](docs/guide.md#parallel-changes-and-merge-order) with `matrix`, `stack`, `worktrees` and `watch`. Run `npm run demo:parallel` to see a checkout that passes every pairwise check and fails when all three branches merge.

Use this checkout for [evidence mode](docs/guide.md#evidence-mode) and [business rules](docs/contracts.md#business-rules-in-040-alpha2). Add `--counterexamples` to show numeric inputs that violate supported rules. Keep reports private. Published npm versions do not yet include these flags.

Try a checkout failure where both branches pass in isolation. Open the generated report locally to trace the price and provider changes and see the repair verified in a second simulation.

```sh
node skills/mergeproof/scripts/cli.mjs demo --evidence --counterexamples --html checkout.html
```

[Release guide](docs/guide.md) · [Framework evidence](benchmark/frameworks/README.md) · [Offline explorer](benchmark/explorer.html) · [Custom checks and generated tests](docs/extensions.md)

[العربية](README.ar.md) · [Prerelease v0.3.1-rc.1](https://github.com/Moeeryani/mergeproof/releases/tag/v0.3.1-rc.1) · [Define a rule](docs/contracts.md) · [Benchmark](benchmark/README.md)

![Checkout demo. Both branches pass. Combining a charge of 106 with a limit of 102 breaks checkout.](assets/demo.gif)

One branch raises a charge from 100 to 106. Another lowers the provider limit from 108 to 102 in a different file. Git merges cleanly. Deep mode suggests a rule and shows **which versions passed**. Confirm the rule to make future violations block the recommendation.

| Version | Charge | Limit | Charge ≤ limit |
| --- | ---: | ---: | --- |
| Common ancestor | 100 | 108 | Pass |
| main | 106 | 108 | Pass |
| feature | 100 | 102 | Pass |
| Combined | 106 | 102 | **Fails** |

## Install the published RC

Requires Node.js 20+ and Git 2.38+. The standalone skill includes the YAML parser. Install the [npm package](https://www.npmjs.com/package/@moeeryani/mergeproof) or try the example in a release checkout.

```sh
npm install -g @moeeryani/mergeproof@0.3.1-rc.1
mergeproof --version
```

### Run a disposable demo

```sh
git clone --branch feature/v0.4.0 https://github.com/Moeeryani/mergeproof.git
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

[Contribute a case](CONTRIBUTING.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [MIT](LICENSE)

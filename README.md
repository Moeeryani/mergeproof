# MergeProof

**Git merged it. Will it work?** Check how two branches behave together before merging. Run locally as a CLI or use the agent skill for a deeper review.

[العربية](README.ar.md) · [Download v0.1.0](https://github.com/Moeeryani/mergeproof/releases/tag/v0.1.0) · [Define a rule](docs/contracts.md) · [Benchmark](benchmark/README.md)

![Checkout demo. Both branches pass. Combining a charge of 106 with a limit of 102 breaks checkout.](assets/demo.gif)

One branch raises a charge from 100 to 106. Another lowers the provider limit from 108 to 102 in a different file. Git merges cleanly. A declared rule catches the failure and shows **which versions passed**.

| Version | Charge | Limit | Charge ≤ limit |
| --- | ---: | ---: | --- |
| Common ancestor | 100 | 108 | Pass |
| main | 106 | 108 | Pass |
| feature | 100 | 102 | Pass |
| Combined | 106 | 102 | **Block** |

## Try it locally

Requires Node.js 20+ and Git 2.38+. No runtime npm dependencies.

Install the [CLI from npm](https://www.npmjs.com/package/@moeeryani/mergeproof).

```sh
npm install -g @moeeryani/mergeproof
mergeproof --version
```

To try the checkout demo in a temporary repository, clone the release and run the demo script.

```sh
git clone --branch v0.1.0 https://github.com/Moeeryani/mergeproof.git
cd mergeproof
npm run demo
```

To install only the CLI from the verified release archive, run

```sh
npm install -g https://raw.githubusercontent.com/Moeeryani/mergeproof/b0633b0bbf04ff50e328c4ce70f7ae7744c3be23/moeeryani-mergeproof-0.1.0.tgz
```

Open [docs/index.html](docs/index.html) locally to experiment with the limit. In a full clone of your own repository, fetch the revisions you intend to compare. Put the incoming branch first.

```sh
mergeproof audit feature main --deep --html report.html --output report.json
```

The CLI reads committed revisions. It uses a disposable Git object store and leaves your branch, index and working files alone. Reports require new filenames. Use an output directory outside your project for sensitive reports.

## Install the agent skill

```sh
npx skills add Moeeryani/mergeproof --skill mergeproof
```

Select your agent and installation scope. Review the [skill](skills/mergeproof/SKILL.md) before installing. For a pinned copy, run `npx skills add . --skill mergeproof` inside the release checkout and choose global installation.

> $mergeproof Audit feature into main in deep mode. Show what breaks only after combining, give file evidence, and identify untested risks. Leave my checkout unchanged.

The skill guides an agent through [40 review checks](skills/mergeproof/references/checks.tsv), including permissions, data migrations, release order and rollback. The CLI leaves these marked unverified for a reviewer. Agent results depend on the model, tools and available evidence.

## What runs automatically?

- Simulate a merge, identify textual conflicts and compare changes from both parents.
- Evaluate [declared JSON rules](docs/contracts.md) across four versions. A new violation of a passing target rule blocks the merge recommendation.
- Flag selected changes to JSON OpenAPI contracts, package manifests, migration ordering and path casing for review.
- Add `--deep` to inspect relative JavaScript and TypeScript imports. Heuristics can miss dynamic references or flag custom resolution.
- Use `--json` for stdout or `--changed-contracts` to narrow the text summary.

### Review a GitHub PR locally

Requires authenticated GitHub CLI and the base repository as your verified remote. Example for PR 42 targeting main:

```sh
git fetch origin main refs/pull/42/head
mergeproof pr 42 --deep
```

The CLI reads GitHub metadata twice to detect revision changes. It does not publish comments. For an existing two-parent merge commit M, compare the recorded tree with the simulation using:

```sh
mergeproof audit M^2 M^1 --actual M --deep --json
```

| Exit | Meaning |
| --- | --- |
| 0 | REVIEW · inspect warnings and open checks |
| 1 | BLOCK · a declared rule regressed |
| 2 | CONFLICT · Git needs a resolution |
| 3 | INCOMPLETE or error · inspect gaps or stderr |

**Limits.** A clean audit cannot establish application correctness. Without rules, business constraints require human or agent review. The CLI never runs the application's tests. Validate custom merge drivers, deployment configuration and runtime behavior separately. Shallow history and ambiguous bases are unsupported. Inspection budgets include 2 MB per blob and 32 MB total.

## Evidence and contribution

[100 synthetic clean merges](benchmark/README.md) included 64 failures that appeared only after combining passing branches, 16 incoming regressions and 20 safe cases. These fixtures exercise known rules. Real-world detection rates remain unknown.

[Contribute a case](CONTRIBUTING.md) · [Security](SECURITY.md) · [Roadmap](ROADMAP.md) · [MIT](LICENSE)

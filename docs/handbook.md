# Using and extending MergeProof

[العربية](handbook.ar.md) · [Command guide](guide.md) · [Policy reference](contracts.md) · [Runtime isolation](runtime.md)

## First review

From a trusted checkout of `feature/v0.4.0`, use Node 20+ and Git 2.38+. Install Python 3.9+ for Python analysis and the SQLite demo. The development CLI needs no npm install. Run the first two commands to check the version and try an isolated example. Run the last two from a complete checkout where HEAD contains the incoming work and main is the destination. Substitute your local destination ref if needed.

```sh
node skills/mergeproof/scripts/cli.mjs --version
node skills/mergeproof/scripts/cli.mjs demo --evidence --brief
node skills/mergeproof/scripts/cli.mjs doctor --json
node skills/mergeproof/scripts/cli.mjs audit HEAD main --deep --evidence --json
```

For another project, use the absolute path to the trusted cli.mjs while working in that project's directory. Check the pinned source and target. All inputs come from committed revisions. Commit intended edits first. Keep reports private because they can contain paths, fragments and business values.

Try the [offline playground](https://github.com/Moeeryani/mergeproof/blob/feature/v0.4.0/examples/playground/index.html). Download the HTML file and open it locally. Select a scenario and change one input. Compare the independent check with the verdict. In the source checkout, each command below creates disposable repositories and verifies the real merge trees for three variants.

```sh
npm run playground -- checkout
npm run playground -- customer
npm run playground -- withdrawal
npm run playground -- migration
npm run playground -- parallel
```

Try the $106 limit, a response without email, the $800 boundary and a rename of city. In the final example, compare a pair of agents with all three at the 20-cent cap. Each pair fits. Together the agents charge 24 cents. The [benchmark](https://github.com/Moeeryani/mergeproof/tree/feature/v0.4.0/benchmark/mergeproof-bench) measures a separate set of observations.

## Move from 0.3

1. Record your current CLI version, archive and exit-code policy. Keep the existing install available. Use a separate prefix for the development package. Confirm its version is 0.4.0-beta.3. A registry installation of the published RC will give different commands.
2. On the same refs compare ordinary audit with `--evidence`. The default audit retains legacy verdicts. Brief output enables evidence mode. Compare `decision.legacyVerdict`, `verdict`, active signals and `decision.coverage.views`. Missing observations can change an old REVIEW into INCOMPLETE.
3. Check how your consumer treats each outcome before making it mandatory. Plain REVIEW and PASS both return 0. A policy block returns 1, merge conflict 2, incomplete inspection or execution error 3. Read the JSON verdict and handle missing JSON as an error. Use `--block-on-review` only after examining warnings. A BLOCK may still have partial coverage.
4. Verify a failure, safe control and unsupported case. Keep the old command and policy until all consumers handle the new outcomes. To roll back, restore the pinned prior archive and original flags, then rerun those cases. Use a fresh cache directory for comparisons.

## Architecture and detector development

The source modules below live under `skills/mergeproof/scripts`.

| Stage | Responsibility | Check when changing it |
| --- | --- | --- |
| cli.mjs, audit.mjs, git-session.mjs | Pin source and target, identify common ancestors, form a candidate Git tree or inspect the recorded merge | Verify parent order, actual tree identity, conflicts and a clean worktree |
| objects.mjs, rules.mjs, discover.mjs | Read versioned blobs, enforce the target policy, collect suggestions | Distinguish a missing key from unavailable data. Do not promote coincidental names to a policy |
| semantic.mjs, impact.mjs | Analyze supported source constructs and connect consumers to providers | Account for skipped files, ambiguous bindings and parser limits |
| evidence.mjs, report.mjs | Attribute findings, deduplicate, apply policy and render the report | Preserve raw states, locations, fingerprints, coverage, CLI compatibility and export tests |

Start a detector with a minimal failing example using `repo().branches(base, target, incoming)` in benchmark/fixtures.mjs. Register cleanup with the test context. For a value relationship, prefer a [declared rule](contracts.md) in the target. For a new built-in predicate, follow a similar rule in rules.mjs or the relevant language module. Read each snapshot through the provided store. Include rule, path, location, states and a concise explanation. Keep verdict policy in the decision stage. Mark unknown input explicitly and surface coverage gaps. Never execute files from a revision.

A merge-induced failure requires a passing base, passing parents and failing candidate. Compare the same logical check on all four. Test reversed branch direction, pre-existing failure, missing input, unsupported syntax, a nearby safe boundary and a repair. Assert the independent behavior as well as the expected finding. A warning about two similarly named values alone has limited evidentiary value. See the [evidence model](guide.md#evidence-mode) for E0–E4.

## Write a trusted plugin

A plugin is a synchronous function supplied by a trusted Node host. The repository policy cannot load executable code. The function runs with the host's permissions. Keep it deterministic. This example assumes one currency and nonnegative integer cents. Save it as credit-check.mjs alongside your host.

```js
// Import only from a trusted host. All three values are in cents.
export const credit = {
  id: "credit",
  inputs: ["subtotal", "shipping", "credit"].map((name) => ({
    file: name + ".json",
    pointer: "/cents",
  })),
  test([price, shipping, limit]) {
    const total = price + shipping;
    if (
      ![price, shipping, limit, total].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      )
    )
      throw Error("Expected nonnegative safe integers");
    return total <= limit;
  },
};
```

Install the reviewed archive in the host's own project. Use `cwd` to select the project under review. Supply up to 100 unique checks and 1–50 JSON or YAML inputs per check. The host matches these inputs by JSON pointer.

```js
import { audit } from "@moeeryani/mergeproof";
import { credit } from "./credit-check.mjs";
const report = audit("feature", "main", {
  cwd: process.argv[2], evidence: true, checks: [credit]
});
console.log(report.verdict, report.probes);
```

With credit 100, raise the subtotal from 80 to 85 on main and shipping from 5 to 16 on feature. Both parents pass. A total of 101 gives a merge-induced BLOCK. Shipping of 15 passes. Missing fields fail the check. Invalid amounts throw, producing an unknown state and a coverage gap. Returning a promise or any other non-boolean also leaves the check unresolved. See [extensions](extensions.md) for test generation.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| Missing ref or shallow clone | Run git branch -a and git rev-parse --is-shallow-repository. Obtain complete history from the trusted remote, verify direction and retry |
| INCOMPLETE or exit 3 | Read stderr, gaps, decision.coverage.views and semantic.skippedFiles. Check Python availability, parser diagnostics and limits. Do not map missing data to PASS |
| A clean merge gets REVIEW | Compare the actual consumer and provider and verify units. An unrelated column rename can still affect other readers |
| A report cannot be written | Choose an unused filename in a writable private directory outside the worktree. Existing files are protected |
| Windows editor cannot find the CLI | Verify Node and the global npm prefix on the extension host PATH and restart the editor. Trust only reviewed workspaces |
| A runtime check is unavailable | Verify the reviewed image and isolation settings in the runtime guide. Keep static coverage distinct from runtime evidence |

## Contribute

Work in a clean branch. Start with a synthetic example, add a regression in tests, describe the user-visible effect, and include a repair and safe control. Document changes to limits, output or policy in both languages. From the source checkout run the following focused checks before the full local suite described in [TESTING.md](https://github.com/Moeeryani/mergeproof/blob/feature/v0.4.0/TESTING.md).

```sh
node --test tests/handbook.test.mjs tests/playground.test.mjs
npm run playground:verify
npm run benchmark:verify
```

Report platform, versions, failed and skipped tests and unresolved evidence. Keep private source, credentials and identifiable reports out of contributions. Follow the [security guide](https://github.com/Moeeryani/mergeproof/blob/feature/v0.4.0/SECURITY.md) for sensitive reports.

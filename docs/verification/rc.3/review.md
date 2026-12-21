# RC.3 independent review worksheet

**Open.** Keep a private copy with your date, role, independence, conflicts of interest and previous access to predictions. If you are also evaluating real incidents, finish the [blinded production exercise](../rc.2/production.md) first. Use fresh examples. All six pagination projects from the earlier reserve have now been evaluated.

## Before seeing the saved results

Check the [archive identities](README.md) and the [frozen interface](../../releases/v0.4.0-freeze.md). Use a full checkout of the RC.3 evidence revision for the scripts and the following pinned revisions for the product. Review scripts before running them. Use disposable synthetic repositories, keep repository execution off and use local tools only.

```sh
git diff 9b48b9d..68e522f -- package.json skills/mergeproof/scripts
git diff 9b48b9d..68e522f -- tests/guard-getters.test.mjs tests/limit-identity.test.mjs
```

Write down your own expected comparison for base, both parents and the actual merged tree. Include parent-only and merge-induced failures. Check each merge direction and compare the reported tree to Git. Record when the data cannot establish the answer.

| Question | Suggested controls |
| --- | --- |
| Does a request get capped or rejected? | Trace an imported alias through a getter, a wrapper and a conditional. Try below, at and above the cap, then add a separate hard limit below the cap. Record actual values and both guard states. Try an unchanged standalone consumer, then add a second consumer of the raw request or a different maximum. |
| Is a comparison justified? | Try local and imported bindings, shadowed Math or parameters, recursion, branch-dependent expressions, effects, dynamic calls and missing definitions. Distinguish unknown from a missing comparison. Check the analyzer never calls a project function. Check order of operations, decimal boundaries, overflow, division by zero and parameter initializers that write to Math. |
| Which endpoint receives the request? | Include a destination with one provider, two providers, no provider and an edited provider. Change only the caller name. Include an explicit shared contract and duplicate services. Check all four snapshots. |
| Are the two quantities comparable? | Check money versus rows, two money fields, absent fields and units that change on only one side. Check the effect on suppression fingerprints and declared policy. Revisit the [earlier SKU and identity cases](../rc.2/review.md#first-pass). |
| Does selection miss a failure? | Place an importer behind a re-export in a large repo. Compare the ordinary audit, cold and warm scans and expanded scans. Record findings, selected counts, unresolved guards and limits separately. Try an old cache and a fresh directory. |

## Reproduce after recording predictions

Use a verified extraction of the kit. Set KIT to its absolute inner folder. In a full local checkout, use a private empty directory outside npm projects. The examples use a POSIX shell.

```sh
set -eu
OUT=$(mktemp -d)
python3 scripts/verify-package.py "$KIT/candidate.tgz" 68e522f --release
python3 scripts/verify-package.py "$KIT/previous.tgz" 9b48b9d --release
for role in candidate previous; do
  npm install --offline --prefix "$OUT/$role" --ignore-scripts --no-audit --no-fund "$KIT/$role.tgz"
done
RC2="$OUT/previous/node_modules/@moeeryani/mergeproof"
RC3="$OUT/candidate/node_modules/@moeeryani/mergeproof"
node scripts/rc-surface.mjs "$RC3"
node --test tests/guard-getters.test.mjs tests/limit-identity.test.mjs tests/scan.test.mjs
```

Continue in the same shell with the [accuracy reproduction](../../../benchmark/accuracy/rc3/README.md#reproduce) and [performance checks](../../../TESTING.md#alpha6). For each disagreement record minimal files, Git revisions, the predicted and reported states, severity, affected scope, recommended correction and residual risk. Remove private paths, credentials and source before any sharing. State which checks you skipped and why. Give a recommendation and identify unresolved disagreements for maintainer adjudication. Automated checks cannot complete this review.

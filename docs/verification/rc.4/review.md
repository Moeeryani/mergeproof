# RC.4 independent review

**Open.** Work independently and note role, date, prior exposure and any conflict. Finish any [blinded production labeling](../rc.2/production.md) first. Record your own predictions before reading benchmark outputs. Never submit private project data or execute untrusted application code.

## Check the candidate

Use the [verified archives](README.md) with a full checkout. Compare the two pinned packages and review the [freeze](../../releases/v0.4.0-freeze.md). In a fresh directory outside any other npm project, use a verified ZIP extraction with KIT set to its inner folder.

```sh
set -eu
OUT=$(mktemp -d)
git diff 44f2ee7..205e63d -- skills/mergeproof/scripts integrations/runners package.json
python3 scripts/verify-package.py "$KIT/candidate.tgz" 205e63d --release
python3 scripts/verify-package.py "$KIT/previous.tgz" 44f2ee7 --release
for role in candidate previous; do
  npm install --offline --prefix "$OUT/$role" --ignore-scripts --no-audit --no-fund "$KIT/$role.tgz"
done
RC3="$OUT/previous/node_modules/@moeeryani/mergeproof"
RC4="$OUT/candidate/node_modules/@moeeryani/mergeproof"
node scripts/rc-surface.mjs "$RC4"
node --test tests/service-routing.test.mjs tests/limit-identity.test.mjs tests/guard-getters.test.mjs tests/scan.test.mjs
```

## Write expectations before scoring

Use synthetic repositories and record base, both parents, actual merged tree and reverse direction. Check the primary signal, raw comparison, gap, policy decision, generated rules and suggested tests separately.

- Show two identical configuration trees with opposite real contracts. In one, an external caller uses the provider and the provider rejects oversize requests. In the other, the caller uses a different service. Assess the cost of withholding an advisory and of requiring a manual decision in each case.
- Exercise target names and literal addresses, exact and mismatched ports, duplicated providers, alternate names, nested records, changes on either branch, import hints and invalid metadata. Check that a distinct service name cannot establish safety. Try stale suppressions and an explicit hard policy.
- Review the [previous cap and arithmetic controls](../rc.3/review.md) on this revision. Combine a direct cap with an incompatible address. Check missing and stale cache behavior, default budgets, known unit mismatches and an external edge invisible to static analysis.
- Reproduce the [separate benchmark cohorts](../../../benchmark/accuracy/rc4/README.md). Count abstentions and lost positives. Assess warning precision and total manual review load separately. The routing projections test one selected operation per deployment. Independently check the operation-to-provider mapping.

Record minimal reproductions, severity, disagreements, confidence, untested platforms and a recommendation. Review the same package on native systems with the [launcher](../../../scripts/native-kit/rc4/README.md) and [full local procedure](../../../TESTING.md#local-native-procedure). Keep review, installation and developer-session evidence separate.

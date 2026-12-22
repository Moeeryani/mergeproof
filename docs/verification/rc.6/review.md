# RC.6 independent review worksheet

Use a separate full checkout with LF line endings. Verify [both archives and the ZIP](README.md) before running trusted code. Use a disposable local prefix. Keep credentials and network access out of the test. Use the documented Node majors, Git and Python versions in [local testing](../../../TESTING.md#rc6).

## Before viewing predictions

- Read the [protocol](../../../benchmark/accuracy/rc6/PLAN.md) and retrieve both pinned project histories as bare clones. Inspect the source and upstream tests in Git. Classify the offset and count changes at the base, both parents, reconstruction and actual merge. Distinguish incoming repairs from merge-induced failures. Do not execute upstream dependencies or project code.
- Write down the intended outcomes of the two positive-integer caps, the hard rejection controls and the separate result-count test. Challenge whether the projected operations represent the pinned assertions. Inspect the four original service cases separately and consider a caller outside Git.
- Inspect changes to pagination, discovery, cache keys and packaging. Try an extra read of the raw limit, an altered destination, a changed module, a newly added provider, nested duplicates, ambiguous imports and a strict declared rule. Review both unexpected warnings and silent passes. Preserve coverage gaps and inconclusive evidence.

## Reproduce locally

Set KIT to the absolute directory containing the verified candidate.tgz and previous.tgz. Run from the feature checkout. No registry access is needed.

```sh
set -eu
git diff 241b420..51e9e31 -- skills/mergeproof/scripts package.json
python3 scripts/verify-package.py "$KIT/candidate.tgz" 51e9e31 --release
python3 scripts/verify-package.py "$KIT/previous.tgz" 241b420 --release
OUT=$(mktemp -d)
for role in candidate previous; do
  npm install --offline --prefix "$OUT/$role" --ignore-scripts --no-audit --no-fund "$KIT/$role.tgz"
done
RC5="$OUT/previous/node_modules/@moeeryani/mergeproof"
RC6="$OUT/candidate/node_modules/@moeeryani/mergeproof"
node scripts/rc-surface.mjs "$RC6"
node --test tests/pagination-hardening.test.mjs tests/pagination-evidence.test.mjs tests/service-routing.test.mjs tests/limit-identity.test.mjs
node benchmark/accuracy/rc6/operations.mjs "$RC5" "$RC6" > "$OUT/operations.json"
cmp "$OUT/operations.json" benchmark/accuracy/rc6/operations.json
```

Follow the [historical replay](../../../benchmark/accuracy/rc6/README.md#reproduce-offline) with the same installed roots. Compare every recorded tree with its reconstruction and record any disagreement or missing evidence. Include version and digest, platform, outcomes, skipped cases, failure identities, assumptions and impact. Share sanitized findings privately by agreement. A replay by the implementer leaves the independent review open. Use the [production evidence card](../rc.2/production.md) separately.

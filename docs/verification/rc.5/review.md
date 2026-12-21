# Independent review of RC.5

Use a separate, full LF checkout of the feature branch. Preserve the [Windows report for RC.2](../rc.2/windows/REPORT.md) as historical evidence only. Follow the [kit procedure](README.md) to authenticate the ZIP and inspect the sources before running trusted commands. A developer replay cannot sign off this review.

## Before looking at scores

1. Review the [original contract](../../../benchmark/accuracy/PROTOCOL.md) and [RC.5 plan](../../../benchmark/accuracy/rc5/PLAN.md). For every distinct service pair, write down whether the destination and rejection rule are knowable from Git. Consider an external process using the exact same two files.
2. Trace the operation labels to the pinned upstream files. Review the service, selected variable, internal port, caller and alternative provider independently. No upstream code or images are needed. Report unsupported translations.
3. Inspect the diff for the standalone consumer, address binding, cache key, suggestion identities and the declared policy path. Try an extra consumer, changed guard, reversed identities, missing port, mixed variable sources, dynamic overrides and a real hard rule. Record a counterexample that survives the checks.

## Verify locally

Set KIT to the absolute path of the extracted directory containing candidate.tgz. Use Node 20, 22, 24 and 26 with Git and Python as in the [local procedure](../../../TESTING.md#rc5). Keep all calls offline.

```sh
set -eu
git diff 205e63d..241b420 -- skills/mergeproof/scripts package.json
python3 scripts/verify-package.py "$KIT/candidate.tgz" 241b420 --release
python3 scripts/verify-package.py "$KIT/previous.tgz" 205e63d --release
OUT=$(mktemp -d)
for role in candidate previous; do
  npm install --offline --prefix "$OUT/$role" --ignore-scripts --no-audit --no-fund "$KIT/$role.tgz"
done
RC4="$OUT/previous/node_modules/@moeeryani/mergeproof"
RC5="$OUT/candidate/node_modules/@moeeryani/mergeproof"
node scripts/rc-surface.mjs "$RC5"
node --test tests/pagination-evidence.test.mjs tests/service-routing.test.mjs tests/limit-identity.test.mjs
node benchmark/accuracy/rc5/replay.mjs "$RC4" "$RC5" > "$OUT/score.json"
cmp "$OUT/score.json" benchmark/accuracy/rc5/score.json
```

Compare each sorted set of positive tree IDs and the actual endpoints before consulting the [analysis](../../../benchmark/accuracy/rc5/README.md). Keep incomplete rows in the workload denominator and all labeled violations in recall. Record your own result for each cohort and list disagreements. Include reviewer role, date, system, package digests, skipped checks, reproduction steps, impact and disposition. Share sanitized results privately by agreement. Independent production labels and [developer validation](../../beta.md) require separate evidence.

# RC.7 independent review worksheet

**Pending independent review.** Use the [offline kit](README.md), a disposable full checkout with LF endings and a clean local prefix. Review the diff and archive hashes before executing trusted code. Use the [local matrix](../../../TESTING.md#rc7). Keep networking, GitHub Actions, credentials and publication disabled. These instructions concern the technical review. The [blind pilot](../../../benchmark/accuracy/rc7/INDEPENDENT.md) has separate assessors.

## Before running the detector

Read the [precommitted protocol](../../../benchmark/accuracy/rc7/PLAN.md). Independently write down expected behavior for the strict same-service guard, unconditional rejection and capped return at each boundary in both parent orders. Inspect both the shared and split directory layouts. Try both an independent consumer and a remote caller on the four original mismatches. Record whether the original trees contain evidence that rules either out.

Trace the exact bindings through both modules in all four snapshots. Challenge the scope with mutated imports, wrong exports, alias reuse, conditional access, query strings, extra statements, symlinks, changed code, a third reader, a conflicting destination, a nonnumeric operand and a declared hard policy. Verify an unrelated Python or PHP text match cannot silently clear a violation. Check strict mode, deduplication and cache invalidation.

## Reproduce offline

Use a network-isolated shell. Set KIT to the extracted kit directory. Run in the full feature checkout. The contracts script executes only the authored fixture modules, never code from the reserved projects. Keep existing repository tests and the original gate unchanged.

```sh
set -eu
git diff 51e9e31..a262e6f -- skills/mergeproof/scripts package.json
python3 scripts/verify-package.py "$KIT/candidate.tgz" a262e6f --release
python3 scripts/verify-package.py "$KIT/previous.tgz" 51e9e31 --release
OUT=$(mktemp -d)
for role in candidate previous; do
  npm install --offline --prefix "$OUT/$role" --ignore-scripts --no-audit --no-fund "$KIT/$role.tgz"
done
RC6="$OUT/previous/node_modules/@moeeryani/mergeproof"
RC7="$OUT/candidate/node_modules/@moeeryani/mergeproof"
node scripts/rc-surface.mjs "$RC7"
node --test tests/pagination-contracts.test.mjs tests/pagination-hardening.test.mjs tests/pagination-evidence.test.mjs tests/service-routing.test.mjs benchmark/accuracy/rc7/intake.test.mjs
node benchmark/accuracy/rc7/contracts.mjs "$RC6" "$RC7" > "$OUT/contracts.json"
cmp "$OUT/contracts.json" benchmark/accuracy/rc7/contracts.json
```

Then run the [original gate and history checks](../../../benchmark/accuracy/rc7/README.md#reproduce-the-checks). Verify the [security inventory](security.md) independently. Record package hashes, platform, versions, exact commands, skipped checks, errors, unexpected changes, assumptions, severity and any proposed correction. Return sanitized results privately with consent. State prior involvement and any conflicts. An implementer rehearsal cannot establish independent sign-off.

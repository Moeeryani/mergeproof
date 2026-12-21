# RC.2 independent review worksheet

**Open.** Copy this worksheet into a private review record. A reviewer independent of the changes should complete it. Keep the production labeling exercise [separate and blinded](production.md). Do that first if you are also labeling real cases.

## Prepare

Confirm the [kit and package hashes](README.md#identify-the-inputs). Record the reviewer, date, relationship to the implementation, conflicts of interest and any prior exposure to results. Review package source `9b48b9dbdfc385869a68599b9bc0f12e2a596f36`. The [RC.1 freeze](../../releases/v0.4.0-freeze.md) is the compatibility baseline. Use the full [3bbc0f4 checkout](https://github.com/Moeeryani/mergeproof/commit/3bbc0f4d46875c00ab725ff35cde47709d2829da) for tests and later evidence files. Inspect the changes before running them.

```sh
git diff 6638287..9b48b9d -- package.json skills/mergeproof/scripts integrations/runners
git show 379669a 7b809f9 9b48b9d -- skills/mergeproof/scripts
```

## First pass

Before reading the recorded outcomes, write down your own expected behavior for each area. Use small synthetic fixtures with distinct parent edits. Keep the six reserved pagination projects unscored. Never run project code from an untrusted checkout.

| Area | Evidence to produce |
| --- | --- |
| [Stock matching](../../../skills/mergeproof/scripts/discover.mjs) | Draw the order-to-batch mapping independently. Check stable, different, missing and reordered SKUs. Include shared inventory and an explicit substitution rule. Identify any real shortage lost to an exclusion in either direction. |
| [Suppression identity](../../../skills/mergeproof/scripts/discover.mjs) | Hold paths and amounts constant. Change a service, type, case, character 129 or nested field. Reorder object keys only. Compare raw findings, fingerprints and suppressed signals. Check the behavior when identity limits are exceeded. |
| [Getter scope](../../../skills/mergeproof/scripts/javascript.mjs) and [comparison](../../../skills/mergeproof/scripts/semantic.mjs) | Walk base, target, source and merge for inputs below, at and above the bound. Check both operands, arithmetic, shadowing, async, impure and capped getters. Separate a proved comparison from missing coverage. Check that analysis executes no project getter. |
| [Cache](../../../skills/mergeproof/scripts/scan-cache.mjs) and [resource limits](../../../skills/mergeproof/scripts/scan.mjs) | Compare cold and warm results across revisions. Check old caches, default limits, each increased setting alone and both together. Record selected and omitted counts, timeout behavior, retained blockers and gaps. Inspect the other byte and edge limits. |
| [Compatibility and rollback](../../releases/v0.4.0-freeze.md#runtime-changes-and-rollback) | Check the API, exit codes, explicit rules, suppression migration, worker limits and downgrade path. Verify defaults, packaged runner locks, temporary prefixes and absence of automatic execution or uploads. Record any advisory evidence that needs refreshing. |

## Reproduce after writing expectations

From the full checkout use a reviewed installation, never a registry lookup by version. Example POSIX commands assume KIT points to the extracted folder containing candidate.tgz. Use a fresh OUT outside any existing project. The optional Docker matrix has [separate prerequisites](../../../TESTING.md#docker-verification).

```sh
set -eu
out=$(mktemp -d)
python3 scripts/verify-package.py "$KIT/candidate.tgz" 9b48b9d --release
npm install --offline --prefix "$out/install" --ignore-scripts --no-audit --no-fund "$KIT/candidate.tgz"
pkg="$out/install/node_modules/@moeeryani/mergeproof"
node scripts/rc-surface.mjs "$pkg"
node --test tests/limit-identity.test.mjs tests/guard-getters.test.mjs tests/scan.test.mjs tests/measurement.test.mjs tests/freeze.test.mjs
node benchmark/accuracy/guards/project.mjs "$pkg" > "$out/guards.jsonl"
cmp benchmark/accuracy/guards/candidate.jsonl "$out/guards.jsonl"
node benchmark/accuracy/review/replay.mjs "$pkg" --revised > "$out/review.jsonl"
cmp benchmark/accuracy/guards/review.jsonl "$out/review.jsonl"
```

Compare your notes with the [recorded controls](../../../benchmark/accuracy/guards/README.md), [limitations](../v0.4.0-rc.2-guards.md#fixes-and-remaining-risks) and [large scan](../v0.4.0-rc.2-guards.md#large-repository-control). Reproduction alone cannot establish production accuracy. Specifically assess the unrelated-field warnings, cap versus rejection ambiguity, unsupported bodies and unobserved shadowed comparisons. Keep differing cohorts separate.

## Return privately

| Field | Reviewer entry |
| --- | --- |
| Reviewer, independence, date and reviewed commit | |
| ZIP and package hashes, host, tool versions | |
| Scope reviewed, omitted work and reason | |
| Independent expectations and evidence by area | |
| Reproduction results including skips and differences | |
| Defect ID, severity, minimal synthetic reproducer, expected and observed behavior | |
| Disputed claims and remaining risks | |
| Recommendation for this exact input and rationale | Pending |
| Reviewer confirmation and date | Pending |

Use **request changes**, **no blocking issue found in stated scope** or **insufficient evidence**. Record each disagreement and the maintainer's disposition, owner, retest evidence and reviewer response. Preserve the original assessment. Reopen affected items on changes. A review does not authorize publication.

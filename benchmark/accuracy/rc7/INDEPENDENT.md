# Blind production pilot

**Awaiting independent assessors.** The [40 selected merges](pilot.jsonl) contain public Git identifiers only. No predictions or labels have been collected. Selection used topology alone. No upstream code was executed. This pilot cannot supply the planned 100 independent regressions and 100 verified repairs on its own.

## Coordinator

Use separate people for implementation, blind labeling and adjudication. Record conflicts and previous exposure. Freeze the candidate hash from the [kit pins](../../../scripts/native-kit/rc7/pins.json), policy, detector scope, eligibility, sampling dates, supported operation and failure identity before any predictions. Reserve all forks and related projects together. Keep the packets, evidence and signed-off hashes private. Share only consented summaries.

Use two complete bare clones matching the [pins](PLAN.md) and a full feature checkout. Set EVE and QUERY to the absolute bare paths in that order. Set OUT to a fresh private directory outside the checkout. The manifest uses UTF-8 and LF. Neither script needs network access.

```sh
set -eu
d=benchmark/accuracy/rc7
node "$d/pilot.mjs" "$EVE" "$QUERY" > "$OUT/selected.jsonl"
cmp "$d/pilot.jsonl" "$OUT/selected.jsonl"
node --test "$d/intake.test.mjs"
```

Give the assessor only the manifest, trusted upstream evidence and the [evidence card](../../../docs/verification/rc.2/production.md). Withhold MergeProof predictions, prior labels and score summaries. Record exactly one preselected detector and operation per merge. Select by upstream evidence. Keep every conflict, exclusion, unsupported case and missing test. Never replace a difficult case after seeing results.

## Blind assessment

Establish a unique merge base. Reconstruct the proposed tree in a disposable, offline bare clone with hooks and external drivers disabled. Use target first for Git merge-tree. Compare the candidate tree with the historical tree in the manifest. Where they differ, require evidence on the actual reconstruction. Never transfer a label across trees. Use existing trusted evidence or separately approved isolated tests only.

Keep one line per merge in manifest order in a private JSONL file. Use exactly these fields.

| Field | Meaning |
| --- | --- |
| id | Manifest ID |
| tree | Reconstructed 40-character tree ID or null for an unresolved reconstruction |
| detector | Frozen detector code |
| label | regression, safe or unknown |
| basis | Opaque reference to the signed-off card |
| repair | Verified upstream fix commit for a regression, otherwise null |

Use regression only when the same check passes on the base and both parents and fails on the combination. Verify a repair by repeating the check and matching its identity. A safe label requires affirmative behavioral evidence. Use unknown for unresolved disagreements, excluded or unsupported observations, inherited failures and insufficient evidence. Record reasons on the card. Use only letters, digits, hyphens, periods and underscores in private reference codes, at most 80 characters.

Run the following before releasing predictions. Independently timestamp and sign off the resulting SHA-256 outside the checkout. Retain both initial judgments and the adjudicated file.

```sh
node benchmark/accuracy/rc7/intake.mjs "$OUT/labels.jsonl"
```

## Adjudication after the lock

Run the installed package with the recorded source and target on the same candidate. Preserve exact reports, coverage, skipped checks, detector identities, repeated outcomes and failures privately. The adjudicator creates a second JSONL file with id, tree and detector copied from each locked row, plus the following fields.

| Field | Meaning |
| --- | --- |
| candidate | Full SHA-256 of the installed candidate archive |
| signal | none, review or block for this detector and operation |
| complete | Boolean for complete examination of this operation, false on missing coverage |
| matches | Boolean confirming that an observed signal identifies the actual regression |
| evidence | Opaque reference to the private report and adjudication |

Choose the strongest unsuppressed signal for the predefined unit. Keep all additional findings in the card. Set matches false for a wrong identity, missing signal or unscored row. For a null tree use none and incomplete coverage. Set LOCK to the independently recorded label digest.

```sh
node benchmark/accuracy/rc7/intake.mjs "$OUT/labels.jsonl" "$LOCK" "$OUT/outcomes.jsonl"
```

Inspect every disagreement. The script checks structure, order, hash, candidate, detector and tree consistency. It cannot authenticate people, validate a private evidence card or approve a release. Invalid input exits 2. Valid summaries include per-detector Wilson intervals. An unmatched positive signal is a false alert and leaves any actual defect missed. Count each labeled alert or incomplete examination once in effective precision. Show unscored workload separately. Empty denominators are undefined. Independently confirm repairs, evidence on each block, reproducibility and silent failures.

Compare against the [targets](../../../BENCHMARKS.md) including 85% effective precision, 98% blocking precision, 90% supported recall and at most 0.5% false blocks on verified safe cases. Freeze additional disjoint cohorts before their predictions and report separately. Do not combine the pilot with development controls or change the original release gate.

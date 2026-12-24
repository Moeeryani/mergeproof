# Reproducing the prospective gate

Read [the frozen plan](PLAN.md). This experiment is local, does not publish anything and never approves production. Use Node 24, Git and tar. The archive must be the exact previously verified local RC.8 artifact. Pin the following digest independently before accepting observations.

```sh
v=benchmark/accuracy/v2
pin=92591a4025fe43720496288172666c0f52a9802939b4b42bdaccbc9a308ab41e
node "$v/run.mjs" "$pin" "$OUT/new-observations.jsonl" "$ARCHIVE"
node "$v/run.mjs" "$pin" "$OUT/new-observations.jsonl"
node --test "$v/gate.test.mjs"
```

The first command verifies the pinned files and archive, reconstructs the four snapshots and runs both directions. Supply a new private output path. The second command scores saved reports without executing a candidate. Compare its observation digest to the original externally retained digest. A digest alone cannot authenticate who ran the detector. Exit 0 means the authored thresholds were met, 1 means a threshold failed and 2 means invalid evidence or an execution failure. Do not regenerate cases, modify the lock or tune against this cohort. A changed candidate needs another prospectively registered evaluation.

## Reserved real pilot

Use the [independent assessment procedure and exact record formats](../rc7/INDEPENDENT.md) with the new archive digest in lock.json. Keep the original order, verify the actual reconstructed tree on each card, retain all unknowns and do not infer labels from the detector. Never expose predictions before independent adjudication and sign-off. The 40 historical identifiers remain in the original manifest. No third-party project code is needed to validate signed files.

```sh
node "$v/pilot.mjs" "$pin" "$PRIVATE/labels.jsonl"
# An independent coordinator authenticates and timestamps labelLock externally.
node "$v/pilot.mjs" "$pin" "$PRIVATE/labels.jsonl" "$SIGNED_LOCK" "$PRIVATE/outcomes.jsonl"
```

Only the second invocation scores. Label locking binds the exact bytes, candidate and pilot scoring code. The tool does not verify signatures, repair behavior or evidence cards. The independent coordinator must do that. Unknowns incur workload and prevent qualification. A detector needs verified negatives and positives, 100% recall, at least 85% effective precision, at least 98% blocking precision when blocks exist and zero false blocks. Pilot success alone cannot satisfy the wider regression and repair study.

## Follow-up candidate

Keep the first prospective result, including four incomplete inventory checks. After fixing coverage for stable matched product identifiers, freeze the second authored cohort separately. These are new trees from the same design family. They cannot validate production performance independently.

```sh
node benchmark/accuracy/v2/replication.mjs "$OUT/replica"
v="$OUT/replica/benchmark/accuracy/v2"
pin=6db43eaffb8dca753da46768ef8a265b82d06608736c75f0506727ac120014b9
node "$v/run.mjs" "$pin" "$OUT/replica-reports.jsonl" "$UPDATED_ARCHIVE"
```

Use that materialized directory and second pin for any future pilot intake on the updated archive. The first archive, second archive and historical labels are not interchangeable.

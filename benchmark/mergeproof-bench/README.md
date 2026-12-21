# MergeProof Bench · beta.2

Download [index.html](index.html) and open it locally. Start with **Holdout** for the reserved projects. Use **Mutations** and **Mutation discrepancies** to inspect four false warnings and four missed dynamic violations. Filters and search work offline. Only following a commit link leaves the file.

The [protocol](PROTOCOL.md) and [project split](pins.json) were committed at [5dbb362](https://github.com/Moeeryani/mergeproof/commit/5dbb362) before scoring. Detectors stayed at beta.1. The catalog construction and mutation fixtures are separate controlled experiments. Their outcomes cannot estimate production accuracy. See the [verification report](../../docs/verification/v0.4.0-beta.2.md) for the local results and open release gates.

[RC.2 follow-up](../accuracy/guards/README.md) covers the getter fix. The beta.2 dashboard and observations here remain historical. The current replay detects the formerly unsupported numeric getter. The unrelated charge and limit warnings remain.

[RC.3 history replay](../../docs/verification/v0.4.0-rc.3.md#history-and-coverage) differs from this frozen dataset on one project's scope. For a new run at RC.3 add `--rc3` to both check-runs.py commands. The option requires that exact difference. Omit it when checking the original data.

## Verify the saved evidence

From the checkout root, use Node 20 or 24, Python 3.10+ with SQLite and a recent Git with merge-tree stdin support. The recorded replay used Node 24.22.3, Python 3.12.14 and Git 2.56.1 on Linux. These commands work without a network or a repository cache.

```sh
npm run benchmark:verify
node --test tests/measurement.test.mjs
cd benchmark/mergeproof-bench
python3 -B catalog.py --verify
OUT=$(mktemp -d)
node reconstruct.mjs > "$OUT/trees.jsonl" && cmp trees.jsonl "$OUT/trees.jsonl"
node mutations.mjs > "$OUT/mutations.jsonl"
# The RC.2 getter fix changes ten rows. The measurement suite above checks all 80.
# For the historical byte comparison, run both commands at 0e039ff.
# cmp mutations.jsonl "$OUT/mutations.jsonl"
```

The verification command checks the stored inputs, recomputes [scores and SHA-256 digests](score.json) and compares both generated files byte for byte. It does not fetch or replay history. Use `npm run benchmark:dashboard` from the root to deliberately rebuild the scores and HTML after reviewing a change. A new detector version needs a distinct run and a fresh holdout.

## Replay the public histories

Continue from this directory with Bash. Set `CACHE` to a trusted, dedicated directory of full bare repositories named `owner--repo`. To populate an empty cache, add `--fetch` to the history.py command. This explicitly enables HTTPS clones of missing default branches, requires several GB and depends on upstream availability of the pinned commits. Keep the raw pipe private because it contains upstream source. No project dependencies, hooks from a checkout, build scripts or application code are required.

```bash
set -eo pipefail
: "${CACHE:?Set CACHE to the cache directory}"
mkdir -p "$CACHE"
OUT=$(mktemp -d)
python3 -B history.py "$CACHE" | node replay.mjs > "$OUT/history.jsonl"
cmp history.jsonl "$OUT/history.jsonl"
python3 -B repairs.py "$CACHE" > "$OUT/markers.jsonl"
cmp markers.jsonl "$OUT/markers.jsonl"
python3 -B catalog.py "$CACHE" > "$OUT/catalog.json"
cmp catalog.json "$OUT/catalog.json"
node audits.mjs "$CACHE" > "$OUT/audits.jsonl"
python3 -B check-runs.py "$OUT/audits.jsonl"
```

For three workers run `node audits.mjs "$CACHE" i 3` once each with i replaced by 0, 1 and 2 and save each output separately. Pass all three paths to check-runs.py. It sorts by repository and revision and ignores only elapsed time and peak RSS in the observation rows. To reproduce the Linux comparison, put [oasdiff 1.45.0](../../COMPETITIVE_BENCHMARKS.md) on PATH, run `python3 -B compare.py "$CACHE" > "$OUT/compare.json"` and add `--comparison "$OUT/compare.json"` to check-runs.py. Check the platform and version metadata separately.

## What each result measures

- **Recorded resolutions**. Of 496 pins, 182 are held out, 198 are development projects and 116 appeared in earlier studies. Of those, 141, 148 and 114 respectively contributed distinct merges. Drop duplicate Git IDs in pin order. Related projects and shared ancestry can still correlate observations. Each row of [history.jsonl](history.jsonl) includes project, split, tip, counts and a digest of the private input observations. Merge tuples contain commit, target, source, changed path count, scanned count, skipped count, expected and observed marker locations, then expected and observed contract fields.
- **Scope**. Python reads changed regular files in the extension list in [history.py](history.py). Skip NUL data and blobs above 2 MB. Stop accepting files after 300 files or once the accumulated size reaches 4 MB. Excluded extensions and deletions are outside the sample. Node analyzes projected files with hashed paths and a .js suffix to isolate marker matching. Modified root package.json pairs with two valid objects also enter the contract check. Null labels and merges with no eligible text remain unscored. A file with multiple hunks contributes its first complete marker. [Marker checks](markers.jsonl) repeat the CLI audit on actual trees and search descendants for removal at the same path. A removal establishes a textual change only.
- **Manifest and lock agreement**. Mirror tuples contain revision, baseline, field, later repair or null and the two detector observations. Compare the selected manifest field with the root package entry in the lock. This deliberately selects recoveries within five edits and up to eight matched controls per project. [Deep audits](audits.jsonl) compare the original revision and its repair separately to the same baseline, plus one available control per project. Match the exact field and rule ID, check the tree against Git and retain other findings, coverage and costs. A matching pair alone cannot establish a successful install.
- **Catalog**. [Catalog records](catalog.json) contain project, SHA, package name and version. Each pair gives two indices and the SQLite uniqueness result under a hypothetical one-active-record-per-name constraint. Each [tree row](trees.jsonl) gives the clean Git tree ID, observed collision and verdict, in pair order. The input metadata is historical. The branches and business rule are constructed.
- **Mutations**. [Raw trials](mutations.jsonl) vary the charge relative to the limit at five offsets, across eight families and both incoming directions. The expectation comes from arithmetic and the intended relationship. Unrelated quantities stay independent even with matching names. Computed expressions are outside the supported parser scope. Reversed branches can share a tree.
- **Costs**. [Comparison rows](compare.json) include command outcomes, version metadata, phases, elapsed milliseconds and Linux wait4 peak RSS in KiB. Deep measurements include Git tree verification and report cumulative worker high-water memory. They exclude cloning and installation.

## Scoring limits

Precision is TP / (TP + FP). Recall is TP / (TP + FN). A positive with a different identity counts as one miss and an identity error. A missing denominator yields null. False blocks use only verified negative controls with a verdict. Partial scope can overlap a measured predicate. Unknown labels never count as true negatives. The 95% Wilson intervals describe rows and do not account for project clustering or selection. No aggregate product score is calculated.

Python, SQLite and the fixture expectations supply separate automated checks. They do not establish user impact, release safety or independent human agreement. Repeated projects, public library selection, short follow-up windows and the small number of positive marker cases limit generalization.

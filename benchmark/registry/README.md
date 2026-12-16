# Alpha 2 • Independent checks

## Registry collisions across Git branches

[ethereum-lists/chains](https://github.com/ethereum-lists/chains/blob/007c2bed8406eaaed2ccc7c62dd22b021786c7c1/README.md) requires unique names and short names. The [600 pinned comparisons](cases.json) use existing upstream commits, with no edits to source files. Git reconstructed each candidate using its default merge. All 600 merged without textual conflicts.

The scored question is narrow. Which pairs of files in `_data/chains` have matching `name` or `shortName` values only in the candidate? Each comparison has exactly one merge base and changes to the registry on both sides. Python independently decoded every registry JSON record and checked both fields across the base, parents and candidate. All three earlier versions had unique nonempty strings in both fields. The replay checks the exact field and file pairs, along with the Git tree ID.

| Independent label | Comparisons | Exact matches |
|---|---:|---:|
| Newly duplicated identifiers | 100 | 100 |
| Uniqueness preserved | 500 | 500 |

There were 105 distinct conflicting file pairs and 164 field matches across the 100 positives. Of those matches, 78 involved names and 86 involved short names. The [aggregate results](results.json) and [per-comparison output](replay.jsonl) include remaining gaps and other alerts. Row numbers start at zero and correspond to cases.json.

The final run reported zero audit gaps. In 401 comparisons discovery skipped the same intentionally malformed test fixture at `processor/src/test/resources/test_chains/invalid/extracomma/eip155-1.json`. It falls outside the scored registry. The verifier separately confirmed 23 additional chain ID matches between files that were distinct in each parent and one case-insensitive path overlap. Those checks were added after inspecting findings and are excluded from the primary score.

### Sampling and limitations

We inspected 7,311 public pull request heads and their reachable history alongside the default branch. To identify possible collisions, we grouped additions of name or shortName in non-merge diffs, excluding groups with more than 80 occurrences. We retained the first 100 independently confirmed positive trees with no repeated conflicting file pair. For controls, we paired nearby PR heads in descending commit date order. Each control uses two different heads without reuse among controls. All 600 candidate trees are distinct.

These are hypothetical combinations of real changes. Two commits can be years apart. Maintainers may never have proposed merging the revisions together. Revisions share history, and a change can contribute to several positive examples. The selection deliberately enriches for collisions. It provides no estimate of their frequency. Controls establish uniqueness of two fields only. Some branches may have other defects. The independent labels were derived separately from the analyzer in this development cycle. This is a single-project regression benchmark. The [earlier recorded merge study](../bench/README.md) is separate.

### Reproduce

Use Git 2.38+, Node 20+ and Python 3.10+. Use a disposable bare clone. The oracle writes temporary Git objects there. The source project is never installed or executed. Fetching the pull request refs up front avoids repeated requests. Force-pushed or deleted refs can make pins unavailable.

```sh
cache=$(mktemp -d)
git clone --bare --single-branch --no-tags https://github.com/ethereum-lists/chains.git "$cache/chains"
git -C "$cache/chains" fetch --no-tags origin '+refs/pull/*/head:refs/pr/*'
python3 -B benchmark/registry/oracle.py "$cache/chains"
node benchmark/registry/replay.mjs "$cache/chains" > "$cache/replay.jsonl"
python3 -B benchmark/registry/verify.py "$cache/chains" "$cache/replay.jsonl"
```

The verifier requires a complete run and checks supplemental alerts against Git objects separately. Optional parallel shards use a zero-based index and total after the clone path. Pass every output to verify.py.

## Python argument binding

[Results](signature-results.json) cover 4,175 generated call shapes against 719 real top-level function definitions from 468 files in 13 projects. We read up to 150 Python source files per project under selected source directories, excluding migration directories. Decorated functions are omitted. A Python reference implementation constructs inspect.Signature objects from the syntax and calls bind. The JavaScript checker agreed in all 4,175 cases.

The function definitions are real. The calls are generated. This checks argument compatibility independently of import resolution and execution. It does not establish the number of broken callers in those projects. Run `python3 -B benchmark/registry/signatures.py CACHE` against the bare repositories used by the [public history replay](../bench/README.md).

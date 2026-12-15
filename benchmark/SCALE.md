# Historical cross-branch conflicts and large repositories

[Exact revisions](scale-pins.json) · [Observed results](scale-results.json) · [Independent checker](scale.py)

## Five upstream merges and their repairs

In each case Git produced a clean tree identical to the recorded upstream merge. The two branches each had a single migration endpoint in the affected Django app. The merged app had two, so the migration sequence had no single endpoint. The maintainers then reconciled the histories. MergeProof identified the competing leaves in all five cases. The five upstream fixes cleared the split.

| Project and area | Recorded merge | Upstream repair |
| --- | --- | --- |
| Saleor order notes | [b61ccff](https://github.com/saleor/saleor/commit/b61ccff78d495d99520e960814adc67d0943796f) | [Merge order migrations](https://github.com/saleor/saleor/commit/06dda574f7d8192003c388ec42f51a292d12ff39) |
| Saleor product images and inventory | [c62067b](https://github.com/saleor/saleor/commit/c62067bbf1f5e8b84eefec5d5b8201d75cf33bdc) | [Reconcile dependencies](https://github.com/saleor/saleor/commit/e847d4d95353e85c5a39a944b22bbb5219194a7d) |
| Saleor product attributes | [2a4e883](https://github.com/saleor/saleor/commit/2a4e8834c8599e2256f5830ea5df0219b8e6ee9d) | [Merge the two branches](https://github.com/saleor/saleor/commit/6b72ebc3da5b2d972731c90f665e0952111fe13d) |
| Wagtail page locking and publishing | [ee8eda8](https://github.com/wagtail/wagtail/commit/ee8eda83531fd3412263116f9e8e5e2c6cfb57d0) | [Renumber migrations](https://github.com/wagtail/wagtail/commit/8c456a4e176998017dd52933149798b92c86498b) |
| pretix order quantity and form answers | [ff7dd1b](https://github.com/pretix/pretix/commit/ff7dd1b11a424e6f0da286761c7c56591a2c43a5) | [Merge migrations](https://github.com/pretix/pretix/commit/e283f2513da4ca81c144c92694da0093ff8059f8) |

We searched for concurrent migration additions, then checked the original Git objects and upstream repairs. Python's AST parser extracted literal dependencies without importing project code. Django 5.2.20's MigrationGraph independently computed the same-app leaves and checked for missing nodes and cycles. Wagtail retains the original migration files alongside a squash. The checker verified those files and used the original lineage. This test establishes a migration graph conflict only. We did not start the applications, run their entire test suites or establish production impact.

The tool treats these findings as advisory because custom dependencies, external apps and deployed migration state require review. An independent agent replayed the Saleor inventory case and also found an unrelated missed SKU collision when editing existing records. A regression test now covers both a collision and a safe edit.

## Three separate business identifier replays

We compared earlier pull request snapshots against their later upstream revisions in [ethereum-lists/chains](https://github.com/ethereum-lists/chains). The project requires unique names and short names. Three combinations merged without a textual conflict and introduced a new duplicate identifier in distinct records. The inputs are unmodified upstream commits. **These are reconstructed stale-branch combinations.** We found no evidence that those three combined trees shipped.

| Pull request | Newly duplicated identifier | Field |
| --- | --- | --- |
| [3546](https://github.com/ethereum-lists/chains/pull/3546) | Humans.ai Testnet | name |
| [1399](https://github.com/ethereum-lists/chains/pull/1399) | zksync-goerli | shortName |
| [555](https://github.com/ethereum-lists/chains/pull/555) | myOwn Testnet | name |

The independent checker parsed all registry JSON blobs for each parent and the candidate and subtracted existing duplicates. In PR 555 the unrelated SoterOne Mainnet duplicate already existed on both sides. Only the new duplicate counts. All three new collisions were flagged. Cases were selected by searching for overlapping identifiers, so the results cannot estimate precision or recall on random pull requests.

## Scale and costs

The other 24 comparisons are four pinned single-commit updates each for Angular, Babel, NetBox, pretix, Saleor and Wagtail. These are coverage and performance checks without correctness labels. The pinned Babel snapshot has 30,761 paths, including 19,625 scripts. Angular has 11,767 paths. The preview at eed57d5 stopped at 1,500 scripts and reported gaps in eight of the 24 runs. The release searches Git objects for potential consumers, loads matching files and changed scripts, and records the counts in importScan. All 24 completed without reported gaps. A zero count is possible when changes have no relevant module edges.

A single sequential Linux run with cached clones took 9.97 seconds on the preview and 10.53 seconds after the changes. Peak child RSS rose from approximately 125 to 153 MiB. This is a coverage improvement with a cost. Timings include Node startup and vary with host load. The scale runner also prints timing for the broader run including the recorded cases and controls.

## Reproduce

Use Node 20+, Git 2.38+ and Python 3.11+ on Linux. Allow several GB for full Git histories. The optional Python dependency is used only for benchmarking. Use an empty cache directory. PR refs and pinned historical objects must remain available upstream.

```sh
cache=$(mktemp -d)
python3 -m venv "$cache/venv"
"$cache/venv/bin/python" -m pip install Django==5.2.20
"$cache/venv/bin/python" benchmark/scale.py "$cache" > "$cache/results.json"
diff -u benchmark/scale-results.json "$cache/results.json"
```

The runner writes temporary merge objects into the designated bare clones. No upstream files are checked out or executed. Keep Python assertions enabled. The 32 result rows contain 24 scale checks, five historical cases with their five fixes and three reconstructed comparisons. See the separate [191-case corpus](PUBLIC.md) for the original sampling and scoring method.

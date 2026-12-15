# MergeProof Bench • alpha

Run from a working copy of this branch. Use Node 20+, Python 3.9+ and a recent Git. Allow time and disk space for public histories. No tests from downloaded projects run.

## Alpha replay results

[Aggregate counts](results.json) cover 2,000 unique merge commits across 108 projects. The runner verified 1,997 recorded trees. Three merges with multiple best common ancestors were unsupported. Git simulation encountered conflicts in 270 cases. Of 1,727 clean simulations, 25 differed from the recorded resolution. The other 1,702 matched exactly.

The recorded-tree verdicts were 1,937 REVIEW, 59 INCOMPLETE and one BLOCK. Fifty runs included syntax skips. The sole block was the verified Sanctum resolution mistake below. No new source-constraint finding emerged in this sample. The generated guard controls demonstrate a supported pattern, and independent clean-merge examples are still required for that rule. This replay preceded a final symlink cache correction, tested separately.

## Recorded merges

[The manifest](merges.json) fixes the repository tip, merge and two ordered parents. We sampled the recent two-parent history of each available project in rounds, skipping duplicate commit IDs. The sample is weighted toward web libraries and frameworks. It excludes squash merges, most rebases and abandoned pull requests.

```sh
node benchmark/bench/history.mjs /tmp/mp-history
node benchmark/bench/summarize.mjs /tmp/mp-history /tmp/history.jsonl
```

Optional zero-based shard number and total follow the cache path. Complete every shard before counting. The cache contains bare clones named owner--repository. Public history can disappear after force pushes.

[Results](history.jsonl) have one object per project. Each row records merge ID, verdict, Git conflict count, evidence gap count, skipped source version count, rule names and changed path count between the simulated and recorded trees. A null delta means simulation conflicted. An error row contains the merge ID, “error” and reason. The summarizer rejects duplicates, missing pins, unexpected errors and mismatched trees.

The recorded mode checks parent order and uses the actual resolution. Tree verification checks that the analyzer read the intended commit. Only zero delta with no Git conflict demonstrates an identical default simulation. A REVIEW verdict leaves behavioral checks open. A BLOCK result needs investigation. Neither supplies a truth label. Timings, available Python syntax and resource limits can change gap counts.

## Controlled contracts

`node benchmark/bench/controls.mjs` generates 20 repositories with 50 price and limit guards each. The cases rotate JavaScript, TypeScript and Python. Each batch compares a simulated tree to a real Git merge. The expected failure list is computed independently using arithmetic. The suite checks exactly 500 combined violations and 500 safe cases. The repeated pattern limits generalization. See [independent checks](../SCALE.md) for Django migration leaves and registry IDs.

## Path scale

[Paths](paths.json) records ten public tree inventories. For each entry, clone into CACHE/owner--repository using Git with `--bare --filter=blob:none --depth=3` and ensure the pinned commit and its first parent are present. Then run `node benchmark/bench/scale.mjs CACHE benchmark/bench/paths.json`. The script counts paths, first-parent changes and case-folding aliases with lazy fetching disabled. These shallow inventories measure path handling only. They do not establish full audit support at this scale.

## One verified resolution mistake

The [Sanctum merge](https://github.com/laravel/sanctum/commit/91e51b8cc59eeb3fbb95e5de99e18c5fb76e751b) left Git markers at line 5 of tests/HasApiTokensTest.php. The [next commit](https://github.com/laravel/sanctum/commit/30768d437e8d858ba73999ffc2194820a16a4d6c) removed exactly the three marker lines. Both the recorded content and subsequent fix were inspected. Git reported conflicts in the simulation, so this is evidence about reviewing manual resolutions and is excluded from the clean semantic conflict count.

Reproduce the marker and fix check with `node benchmark/bench/resolution.mjs /tmp/mp-history`.

## Other alpha checks

- The [scale replay](scale-results.json) covers 24 large updates, five recorded Django graph splits with upstream fixes and three reconstructed registry collisions. All eight targeted assertions passed. Broader evidence gaps remained in eleven of the 32 rows, including two recorded examples. Use the [scale procedure](../SCALE.md) to inspect the independent checks.
- The existing public replay scored 116 of 191 comparisons under its specific npm and storefront oracles. There was one positive, 115 negatives and no mismatches within that scope. The other 75 were unscored. This sample cannot establish general precision or recall.
- All 20 controlled storefront cases and the existing 100-case contract benchmark passed, including 80 repair checks. The separate source suite matched all 1,000 expectations.
- The ten path inventories covered 912,570 paths in total. Three exceeded 100,000 paths each.

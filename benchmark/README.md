# What the benchmark measures

See [historical conflicts and scale tests](SCALE.md) and [public history replay and controlled storefront tests](PUBLIC.md) for v0.2.0 discovery results.

Run `npm run benchmark` with Git and Node on PATH. To compare a fresh run with the [recorded result](results.json), run from the repository root.

```sh
node benchmark/run.mjs > /tmp/mergeproof-results.json
diff -u benchmark/results.json /tmp/mergeproof-results.json
```

[Fixtures](fixtures.mjs) generate ten families with ten parameter variations each across five rule operators. Each disposable Git repository has a passing base and target. The [runner](run.mjs) compares the predicted tree hash to an actual Git merge and evaluates the combined data with a separate fixture assertion. For each failure it applies a known repair, tests the assertion and repeats the audit.

| Observed category | Count |
|---|---:|
| Both parents pass, combined fails | 64 |
| Source already fails | 16 |
| Combined passes | 20 |
| Git conflicts | 0 |
| Repairs checked | 80 |

The engine blocked all 80 known failures and left all 20 safe examples for review. These cases share templates and explicitly declare the property being checked. They measure implementation consistency on this corpus. They cannot estimate accuracy on unfamiliar repositories, automatic rule discovery, OpenAPI heuristics or AI reviews. A failed Git merge aborts the run. Text conflicts are tested separately in the regression suite.

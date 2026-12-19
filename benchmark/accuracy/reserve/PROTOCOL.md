# Unscored pagination reserve

Reserve the entire [seven projects](pins.json) before reading tests or making detector changes. This convenience sample targets pagination, where a request above a numeric bound can be rejected or handled by the server. Keep every project in the inventory, including projects without usable labels. Check project names and commit overlap against the benchmark tree at 82867e4. Exclude aliases and shared examples. The previous [44 controls](../PROTOCOL.md) stay in development.

## Independent reference

Read pinned public Git objects as data only. Select upstream tests that specify a positive integer request and an explicit finite maximum. Require an assertion of a rejection or successful handling of that request. Prefer contrasts above the maximum, then boundary and below-limit controls. Use the upstream acceptance decision as truth. A successful response capped to the maximum counts as accepted. A numeric inequality alone cannot label a request. Omit ambiguous assertions, defaults without a known maximum, unlimited sentinels and unrelated validation errors. Record the input, limit, behavior, revision and exact evidence locations. Check for historical repairs to the same behavior and distinguish source inspection from an actual failed test followed by a passing repair.

## Holdout use

Do not run MergeProof on these inputs during collection or tune against them. Pin a candidate and an evaluation plan using development cases before any scoring. Keep whole projects together. Count each distinct upstream example once. Separate upstream behavior labels from any later constructed merge or renamed field projection. Do not count these as production merge failures, verified repairs or independent human review. For future merge scoring require a passing base and parents and a checked candidate. Keep unmatched rules, unsupported inputs and incomplete analysis visible. Use a new reserve after scoring.

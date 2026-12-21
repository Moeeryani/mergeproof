# Official exclusions by test name

No unexpected skips, failed cases, cancellations or TODO cases in completed runs. Repeated companion checks are excluded.

## Windows exclusion · 12 · all four versions
- PR mode rejects a moving head
- GitHub preview matches both explicit writes and includes only anchored inline signals
- no implicit writes, no forks, no mixed execution, no stale PR messages
- GitHub checks and comments each revalidate the base immediately before writing
- editor diagnostics skip target edits, symlinks and unsafe locations
- gitlab template executes against a disposable local Git remote
- bitbucket template executes against a disposable local Git remote
- read tracked symlink targets only within the snapshot
- identical link text cannot cache a changed destination
- refuse a cache symlink and leave the destination untouched
- unchanged symlink resolves a different constant in each Git snapshot
- pre-push reviews updates and skips deletion and creation

## Linux Docker · 13 · all four versions
- optional Docker probe reproduces a failure across clean parents
- repeat the same unittest against two reviewed Python images
- application regression across five snapshots in node
- application regression across five snapshots in unittest
- application regression across five snapshots in pytest
- application regression across five snapshots in phpunit
- application regression across five snapshots in jest
- application regression across five snapshots in vitest
- four snapshots in unittest
- four snapshots in pytest
- four snapshots in phpunit
- four snapshots in jest
- four snapshots in vitest

## Filtered Action · 1 · Node 20 only
- composite action reports locally and preserves conflict exit code

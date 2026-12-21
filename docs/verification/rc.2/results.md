# RC.2 verification kit · Local record

20 December 2026 · Linux x64 · [Kit and hashes](README.md) · [Release checklist](../../releases/v0.4.0.md#rc2--independent-verification)

**Hold publication.** The work adds verification tooling and review materials outside the npm package. The [package source](https://github.com/Moeeryani/mergeproof/commit/9b48b9dbdfc385869a68599b9bc0f12e2a596f36) and its [known limitations](../v0.4.0-rc.2-guards.md#fixes-and-remaining-risks) still apply. No developer feedback, independent labels, second review or native Windows or macOS results have been collected.

## Reproducibility

An initial pack from a permissions-restricted working directory failed the release mode check on LICENSE. It was excluded. Two clean clones with umask 022 reproduced the candidate byte for byte. Both npm archives in the kit passed the release verifier against their own commits, 80 files each. The candidate passed all eight malformed-package controls. The builder rejected swapped and repeated packages. The [documented rebuild](README.md#rebuild-and-test-offline) from fresh Git exports reproduced the same ZIP.

## Local runs

The [existing suite](../../../scripts/test-local.mjs) ran on the starting revision 3bbc0f4 and again in a clean clone of [4d8d958](https://github.com/Moeeryani/mergeproof/commit/4d8d9589639452209062719b668595cf96d6a952) with property adapters enabled and the composite Action excluded. The table counts the latter run only. The 334 passes per version comprise 330 ordinary and four integration tests. The 13 Docker tests are separate. Node 20 also lists the filtered Action as skipped.

| Linux Node | npm | Existing suite | [Kit tests](../../../scripts/native-kit/test.py) |
| --- | --- | --- | --- |
| 20.19.5 | 10.9.4 | 334 passed | 5 passed |
| 22.24.0 | 11.19.1 | 334 passed | 5 passed |
| 24.22.3 | 11.19.1 | 334 passed | 5 passed |
| 26.15.1 | 11.19.1 | 334 passed | 5 passed |

- Each isolated kit run used a freshly extracted folder with spaces. Offline global and clean installs and the RC.1 upgrade passed. Both launchers rejected Linux, including PowerShell 7.4.19 on Linux. These rejection checks exercise argument and exit handling only.
- An earlier trial under a parent npm project detected that npm had selected Node 20 instead of the requested Node 24. The runner rejected the inconsistent result. The [tester guide](../../../scripts/native-kit/README.md) explains how to avoid this. No platform result came from that trial.
- The kit stopped before installation with either missing or altered archive. Tests covered incomplete output despite a successful command exit, private report fields, a wrong OS, duplicate or missing Node majors, stale digests, extra fields and malformed reports. The intake tests used synthetic data only.
- Every Node version verified the installed API and MCP surface, all five offline SARIF cases, the playground and the stored benchmark. The 14 guard and identity projections and 63 revised replay rows matched the saved data byte for byte. The [review procedure](review.md#reproduce-after-writing-expectations) passed all 130 focused tests and both comparisons on Node 24. The 23 legacy CLI comparisons against 0.3.1-rc.1 also passed. These checks overlap with the suite. They are reproducibility evidence only.

## Additional checks

- The installed package at 4d8d958 passed both the deep evidence audit and incremental scan against main at 7b43f7c. Both agreed with Git tree `f41b4193b965dbbe1accb70be102a62fad1b042f`, with 191 parsed inputs and zero findings, conflicts, skips, gaps or unresolved comparisons. This covers the selected static checks on those revisions only.
- All 16 Linux upgrades passed across the four Node versions. The kit covers 0.4.0-rc.1. The [separate installation script](../../../scripts/check-install.sh) covers 0.3.0, 0.3.1-beta.2 and 0.3.1-rc.1. These results concern upgrading to RC.2.
- The demo, discovery, parallel, business and holdout controls ran offline. The repair run verified 48 repairs and 12 unchanged controls. Chromium checked the impact report, benchmark dashboard and both playground languages at desktop and mobile widths.
- Normal and optimized Python agreed on the 2,000 stored historical decisions across 108 projects. This checks recorded data. The 44-case development replay still had four false warnings among twelve inferred-limit warnings, below the 85% precision target. No detector was tuned and the six reserved pagination projects remain unscored.

## Docker verification

The [local Docker driver](../../../scripts/test-docker.mjs) ran against an export of 3bbc0f4. The kit commit leaves all runner recipes, product code and Docker tests unchanged. Two offline Linux guests each used a separate writable disk and Docker 29.9.2. One ran Node 20 then 22, the other Node 24 then 26. The five image IDs matched the [18 December runner inventory](../v0.4.0-rc.2-advisories.json). This run used the locally available builds, which differ from the image IDs in the [later guard report](../v0.4.0-rc.2-guards-advisories.json). No fresh security assessment is implied.

All 13 selected tests passed on each version, 52 passes with no failures or cancellations. Node 20 lists 30 unrelated cases excluded by the name filter. The two guests recorded 200 test container starts each and required an empty container list after every version. Both guest jobs and the outer harness exited 0. All five images in each guest passed the isolation probe for uid, capabilities, seccomp, network, mounts, memory, CPU and process limits. Docker reported no swap limit support.

## Pending decisions

Keep the [native matrix](README.md#platform-checklist), [independent assessment](review.md) and [production cards](production.md) open. Retain the unscored pagination reserve. Refresh runner advisories before any release decision. The [0.3.1 stable checks](../v0.3.1.md) and separate owner authorization are still required.

# MergeProof v0.4.0-rc.2 · Native Windows evidence

20 December 2026 · Historical RC.2 verification · Windows 11 25H2 build 26200.9550 x64 · PowerShell 7.7.0

## Scope and provenance

The verification materials came from the feature/v0.4.0 clone of Moeeryani/mergeproof, detached at 85a9f824dd213956ad034f9004c5a767b0192b3d. The ZIP was downloaded as the tracked Git blob at the requested revision. Its SHA-256 matched before any extraction. Four fresh directories with spaces outside npm projects held the kit. Each run used the unmodified PowerShell launcher. No publication, tags, pull requests, Actions or branch updates.

| Input | Digest |
| --- | --- |
| ZIP SHA-256 | 8beed77fe96ee19a5352228a97ad06aabf5ce9150a6bb68925a724cf47a4a999 |
| RC.2 SHA-256 | 4711ad72d2a5ef575eef57997e5e62838688185817e348e1ad296a89b280f1a0 |
| RC.2 SHA-512 | 22778d82d1310c9944483321739244692eb71d80a4416fe10c2546351cba2ae5397c8a13a989566f68233da55a554094865f09e9f3ba83a980c269c97d6b60b9 |
| RC.1 SHA-256 | a04752d39eceb3e71b3f3dc8cd4cbc5ac7a498dcfdadff7c39fafeb15369a153 |

The kit specifies 3bbc0f4d46875c00ab725ff35cde47709d2829da for source testing. Separate detached full clones at that revision used core.autocrlf=false and core.symlinks=true. Git showed no changes to skills, tests, integrations, benchmark or package.json between that revision and the verification commit. All four working trees were clean with zero CRLF or mixed files in the tracked LF checkout. The test runs used native x64 Windows processes without emulation, WSL or containers.

Git for Windows 2.49.0.windows.1, Python 3.11.9 with SQLite 3.45.1, VS Code 1.142.0 x64. Node 24 was already installed. The other three portable Windows x64 ZIPs matched the Node distribution SHA-256 lists. The virtual environment supplied Hypothesis 6.177.1 and z3-solver 5.5.0.0. fast-check 4.11.1 was installed locally without a lockfile change. MERGEPROOF_PROPERTIES=1 and PYTHONUTF8=1 were set. Git system and global configuration were isolated for the matrix.

## Installation and companion checks

Every launcher exited 0. The four original JSON reports passed scripts/native-kit/check-reports.py win32 with no missing majors. The kit checked both archives, global prefix with spaces, clean local install, RC.1 to RC.2 local upgrade, packaged reference files, Windows launcher, CLI demo, API, MCP initialization and editor adapter. No install prefixes or fixture directories remained. Node 22, 24 and 26 left only node-compile-cache in their kit temp roots.

The separate node --test tests/handbook.test.mjs tests/playground.test.mjs run passed 22 tests per version with zero failed, cancelled or skipped. Both npm run playground:verify and npm run benchmark:verify exited 0 on every version. The focused integration filter from scripts/test-local.mjs passed three tests per version with zero failures or cancellations. One MCP stdio process handled initialization, tool discovery, audit, graph and rejected overrides. Both editor tests passed. Pre-push was skipped on Windows. Node 20 also listed the excluded composite Action as a name-filter skip. Companion runs overlap the full suite and are never added to its totals.

## Additional native integration on Node 24

- Installed the original candidate globally in a disposable prefix with spaces. PowerShell and cmd.exe both resolved mergeproof --version as 0.4.0-rc.2. Native backslash paths worked for the CLI and editor.
- Used synthetic Git repositories under a path containing spaces, accented Latin text and Chinese characters. With benchmark/fixtures.mjs scenario(domains[0], 8), audit feature main --json gave REVIEW 0, adding --evidence gave PASS 0, and adding an untracked file with evidence gave INCOMPLETE 3. Scenario index 0 gave BLOCK 1. Three competing versions of a spaced filename produced CONFLICT 2 for both LF and CRLF working files. Git recorded LF in both indexes.
- Default Git symlink support was disabled. Native creation succeeded and explicitly enabling core.symlinks in both line-ending fixtures resulted in index mode 120000 and a real link after checkout. A separate private export enabled that setting during fixture creation and lifted only four Windows skip guards. Snapshot containment, changed link destinations, cache link refusal and semantic alias resolution passed 4/4. These supplemental tests leave official skips intact.
- Held a file open with FileShare.None during removeTemp. Two 450 ms locks ended with successful directory removal. A 2500 ms lock propagated EPERM and retained the directory. Retrying after unlock removed it. This is expected bounded retry behavior.
- The first VS Code smoke session activated the extension but returned status 3. Git reported a missing GIT_CONFIG_VALUE_0 despite an inherited GIT_CONFIG_COUNT. The code.cmd wrapper returned zero, so its exit alone is unreliable. Reproduce the Git environment error in a disposable shell with GIT_CONFIG_COUNT=1, GIT_CONFIG_KEY_0 set and GIT_CONFIG_VALUE_0 absent, then run git rev-parse HEAD. Clear incomplete overrides before launching the isolated test profile. Low severity test-environment issue. The second run used Code.exe directly with inherited Git variables cleared and global/system config isolated. The extension host logged the official smoke.cjs success marker on the same synthetic Unicode workspace, demonstrating global CLI discovery, checkout-limit BLOCK, merge-induced evidence, source diagnostics and clearing. Trust was disabled only for disposable test profiles. The second GUI process exit code was not captured.

## Execution history

The first four test-local processes stopped during a session interruption. They emitted 156 case lines each for Node 20, 22 and 24 and 141 for Node 26, with no final summaries. These aborted runs are retained privately and excluded from completed totals. They cannot establish zero cancellations. Fresh full runs used separate temporary roots. Raw logs, environment data and absolute fixture paths remain outside this evidence directory.

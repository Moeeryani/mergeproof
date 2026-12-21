# MergeProof v0.4.0-rc.2 Windows verification

**VERIFIED for RC.2 on native Windows** · 20 December 2026

This evidence applies only to RC.2. Later candidates require separate verification. The four JSON reports remain private per the kit instructions.

Recommend maintainer closure of the Windows install, upgrade and suite-review item for this exact candidate. All four official reports were accepted, every requested command completed on each version, and every skipped test matched a documented platform condition or the Action filter. No unresolved candidate defect was observed. Keep publication on hold. The macOS, external developer, production-label, second-review and release-order decisions remain separate. No checklist or branch was changed.

[Method, hashes, environment and reruns](method.md) · [Compatibility CSV](compatibility.csv) · [Every skipped test](skips.md)

## Compatibility matrix

Native Windows 11 x64, Git 2.49.0.windows.1, PowerShell 7.7.0, Python 3.11.9 and SQLite 3.45.1. The kit came from 85a9f824dd213956ad034f9004c5a767b0192b3d. The full suites used the kit-specified LF revision 3bbc0f4d46875c00ab725ff35cde47709d2829da.

| Node | npm | Install and upgrade | Passed | Failed | Cancelled | Skipped | Handbook + playground | Playground / benchmark exits |
|---|---|---|---:|---:|---:|---:|---:|---|
| 20.20.2 | 10.8.2 | Pass | 322 | 0 | 0 | 26 | 22 passed | 0 / 0 |
| 22.24.0 | 10.9.9 | Pass | 322 | 0 | 0 | 25 | 22 passed | 0 / 0 |
| 24.5.0 | 11.5.2 | Pass | 322 | 0 | 0 | 25 | 22 passed | 0 / 0 |
| 26.15.1 | 11.21.3 | Pass | 322 | 0 | 0 | 25 | 22 passed | 0 / 0 |

Each node scripts/test-local.mjs run exited 0 with 319 ordinary and 3 integration passes. The additional handbook and playground column repeats tests already included. All four suites passed fast-check, Hypothesis and Z3, MCP audit and graph in one session, transient and persistent cleanup checks, and four generated regression checks. The lte, subset and contains tests observed exit 1 before applying each patch and 0 afterward. The fourth exercised a committed repair. All four fresh suite temp roots were empty afterward. All source checkouts remained clean.

## Exceptions and risk

- **Windows** · 11 ordinary tests and one pre-push integration use explicit Windows exclusions. They cover POSIX shell fixtures, provider templates, editor diagnostics and links. In-test Unix mode and link assertions in scan and parallel are also conditional. Four supplemental link probes passed separately on Node 24. Keep the official exclusions visible. Consider capability-based link tests in a future test-only change.
- **Linux Docker** · 13 opt-in cases per version were outside this native run. No Linux results were imported. The composite Action was excluded throughout. Only Node 20 prints the extra filtered case.
- **Execution interruptions** · The original full runs stopped without summaries. Their partial results are excluded. All four complete reruns finished with zero cancellations.
- **Low severity environment issue** · The initial VS Code smoke failed with incomplete inherited Git configuration. The clean profile rerun logged the official success marker. See the method for reproduction and mitigation. Check the extension-host result before trusting a GUI launcher exit.
- **Candidate fixes** · No reproducible product defect requiring a patch. No candidate or test changes were used for the official results.

## Installed CLI observations

Additional manual integration scope was Node 24. Both PowerShell and Command Prompt reported version 0.4.0-rc.2 and BLOCK 1 on the synthetic checkout using audit HEAD main --evidence --json. The installed CLI also returned REVIEW 0, PASS 0, INCOMPLETE 3, and CONFLICT 2 under both LF and CRLF for the conflict fixture. A nonexistent source ref caused a real Git inspection error and exit 3. VS Code 1.142.0 discovered the temporary global install. Unicode and spaced paths, native separators, Git links and actual exclusive Windows locks are detailed in the method.

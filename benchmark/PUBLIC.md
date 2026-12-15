# Public Git history replay

**191 pinned comparisons in 13 public repositories** produced one independently verified npm dependency discrepancy and one recorded merge with unresolved conflict markers. No inferred business rule failed exclusively after combining two passing parents in this historical sample. The separate storefront experiment below deliberately creates that condition.

[Commit IDs](public-pins.json) · [All observations](public-results.json) · [Runner](public.mjs) · [Storefront cases](storefront-results.json)

## Two examples worth inspecting

- [Axios bdba1329](https://github.com/axios/axios/commit/bdba132964d91d2e74341cf0af0a54e4d2346870) updated Vitest in tests/smoke/esm/package.json from 4.1.5 to 4.1.9. The nested lockfile still specified 4.1.5 in packages[""].devDependencies. This incoming mismatch was already present on the source. Its effect on a build was not tested.
- [Express e5feb9fc](https://github.com/expressjs/express/commit/e5feb9fcc9ab2c8a770a5380d79e135d86889a4c) recorded a version conflict inside package.json. The candidate contained literal conflict markers at line 4. MergeProof blocked the recorded result. The following [merge f9256ef3](https://github.com/expressjs/express/commit/f9256ef36fa97da0c1f2b90e789a694e97fa59de) had a valid candidate manifest and an invalid target baseline. This is a separate deterministic check outside the discovery score.

These observations describe historical commits only. They establish no current defect or production impact.

## Reproduce

Run from the release checkout. Use a new directory with space for full Git histories. The first command downloads public Git objects, including a Recharts history exceeding 500 MB. The runner never installs dependencies or executes upstream project code.

```sh
cache=$(mktemp -d)
node benchmark/public.mjs "$cache" > "$cache/observed.json"
diff -u benchmark/public-results.json "$cache/observed.json"
node benchmark/storefront.mjs "$cache" > "$cache/storefront.json"
diff -u benchmark/storefront-results.json "$cache/storefront.json"
```

The published run used Node 24.22.3 and Git 2.56.1 on Linux. With the histories cached, all 191 deep audits and independent comparisons took approximately 43 seconds on this machine. Timings vary with hardware, repository size and Git version. If a project rewrites history, supply a bare mirror containing the pinned commits. No live branch names participate in scoring.

## Sample and scoring

For each project we selected up to five recent two-parent merges along the first-parent lineage and ten recent non-merge first-parent edits to package.json or Dawn's settings schema. The recorded tip and exact selections are pinned. The 61 merge cases compare actual recorded trees against both parents and the simulated merge. Fourteen simulations encountered Git conflicts. The 130 single-commit updates simulate a fast-forward from the parent.

The independent checker reads Git blobs directly. It compares available npm root and nested lockfile fields to manifests, and checks min ≤ default ≤ max for Dawn range settings. A comparison requires a passing base, a passing target and a readable candidate field. Missing endpoints fall outside this score. Labels measure whether any warning in that family occurred for a comparison with any broken assertion in that family. This is case-level scoring. Other findings, including TypeScript, marker and OpenAPI warnings, remain outside the score.

| Dataset | Cases | Verified discrepancy flagged | No discrepancy or warning | False alarm | Miss | Unscored |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Development | 101 | 1 | 70 | 0 | 0 | 30 |
| Held-out projects | 90 | 0 | 45 | 0 | 0 | 45 |
| All | 191 | 1 | 115 | 0 | 0 | 75 |

Development used Shopify Dawn, Commander.js, Axios, Express, Marked, i18next and Fastify. The initial run exposed malformed-manifest handling and an omission of nested lockfiles in the scoring code. Both were corrected before collecting the final results. The held-out projects were Chalk, ESLint, Got, JSON5, UUID and Recharts. The last three were included to increase lockfile coverage. There were no positive examples in the scored held-out set. Recall on new projects remains unknown.

The CLI issued 189 REVIEW, one INCOMPLETE and one BLOCK verdict. Two Express cases have gaps, including the blocked merge. Both involve committed invalid manifests. The release resolved all 24 earlier inspection gaps in ESLint, UUID and Recharts. See [large-project and conflict checks](SCALE.md) for additional evidence. A scored assertion can coexist with a gap elsewhere in the audit. No row crashed. A REVIEW result still needs manual validation.

## Controlled storefront experiment

The [paired runner](storefront.mjs) starts with the unmodified [Dawn settings schema](https://github.com/Shopify/dawn/blob/ff017e5e8e628baecea4dd43fc94b6c1116fee3e/config/settings_schema.json). It selects ten range settings with room for two lower steps. Each pair gets a fresh local repository. The target increases the minimum by one step. The source lowers the default to either the old minimum or the new boundary. Both parents satisfy the bounds. The runner checks that a real Git merge matches the simulated tree and reads the resulting default independently.

Discovery identified the exact lower-bound relationship in **10 of 10 injected failures** and raised **zero warnings in the 10 safe counterparts**. These 20 controlled examples use one repeated pattern on real data. They are separate from the 191 historical comparisons and the 100 declared-rule fixtures.

## Packaging check

Using skills 1.11.0 in a temporary project, we selected Codex, Claude Code, Cursor, GitHub Copilot, Gemini CLI, Windsurf, OpenCode and Cline. The installer placed three distinct copies under .agents, .claude and .windsurf. Each copy matched the source skill, reported version 0.2.0 and returned byte-identical JSON for the Axios case compared with the source CLI and a clean install from the npm tarball. This tests the helper and installer. The agents' model responses and ability to trigger the skill remain untested.

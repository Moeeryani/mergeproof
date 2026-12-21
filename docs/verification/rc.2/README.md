# RC.2 verification kit and review packet

[Download the Windows and macOS ZIP](mergeproof-rc2.zip) · [Tester instructions](../../../scripts/native-kit/README.md) · [Independent review](review.md) · [Production evidence form](production.md) · [Local verification](results.md)

**Unpublished candidate.** This packet prepares the [open RC.2 checks](../../releases/v0.4.0.md#rc2--independent-verification). A maintainer must review real evidence before updating the checklist. The installation run, full platform tests, developer feedback and independent review are separate.

## Identify the inputs

Give testers the ZIP and the expected digest through a trusted channel. Use the download button on the ZIP file page. The repository source download is a different archive. Verify the entire ZIP **before** extraction. Stop on any mismatch. Multiple RC.2 archives have the same version.

| Input | SHA-256 |
| --- | --- |
| mergeproof-rc2.zip | `8beed77fe96ee19a5352228a97ad06aabf5ce9150a6bb68925a724cf47a4a999` |
| [candidate.tgz · RC.2](../v0.4.0-rc.2-guards.md#package-and-installation) | `4711ad72d2a5ef575eef57997e5e62838688185817e348e1ad296a89b280f1a0` |
| [previous.tgz · RC.1](../v0.4.0-rc.1.md) | `a04752d39eceb3e71b3f3dc8cd4cbc5ac7a498dcfdadff7c39fafeb15369a153` |

The ZIP includes both local npm packages, the two launchers and just the installation fixtures and reference files needed by the [native checker](../../../scripts/check-native.mjs). The [builder](../../../scripts/native-kit/build.py) verifies both package inventories, contents and modes against the [pinned commits](../../../scripts/native-kit/pins.json). The [runner](../../../scripts/native-kit/verify.mjs) checks both hashes before invoking npm. No network access or GitHub login is needed for a run.

## Platform checklist

1. Read the [instructions](../../../scripts/native-kit/README.md). Run `.\verify-windows.ps1` in PowerShell or `sh ./verify-macos.sh` in Terminal on the matching system. Use a clean folder outside any npm project. Repeat on Node 20, 22, 24 and 26. Record skipped versions and the OS release, hardware architecture, any emulation and test date separately. The JSON reports the Node process architecture.
2. Keep the JSON files outside version control. Collect them privately with consent. Review each failure and rerun, even if a later attempt passed. Compare what the tester reports against the ZIP digest and exact environment. The JSON is self-reported evidence and can be edited. An automated check cannot authenticate the machine or the tester.
3. For a full native run, use a separate clean LF checkout of [3bbc0f4](https://github.com/Moeeryani/mergeproof/commit/3bbc0f4d46875c00ab725ff35cde47709d2829da) with the same package contents. Follow the [local procedure](../../../TESTING.md#local-native-procedure), including the handbook, playground and benchmark checks. Run `node scripts/test-local.mjs` with optional property adapters when available. Use Git symlink support on Windows. Record passed, failed, skipped and cancelled counts and any limitations. Keep conditional skips visible. Do not run the composite Action.
4. Only with separate consent, use the [developer session](../../beta.md) for a real decision. A synthetic fixture or a successful install does not count. If also testing [0.3.1](../v0.3.1.md), use its own verified input, separate checkout, Node 20 and 24, and the [stabilization checklist](../../../HANDOVER.md#validation-sequence). Never reuse RC.2 results for that version.

### Intake

Use the maintainer checkout. Pass the private reports as individual file arguments, one platform per command. Replace the filenames below. Run the same command with `darwin` for macOS.

```sh
python3 scripts/native-kit/check-reports.py win32 node20.json node22.json node24.json node26.json
```

Exit 0 means all four Node majors have a well-formed installation pass for that platform and the supplied set has no rejected reports. Duplicate successes count once. An invalid, failed or partial set exits nonzero. Save the original evidence and investigate rejected reports by argument number. Others may be missing entirely. Confirm reported tool versions, local suite coverage and any skips manually. Keep Linux results separate.

| Platform | Node 20 | Node 22 | Node 24 | Node 26 | Full suite and exceptions |
| --- | --- | --- | --- | --- | --- |
| Windows | Pass | Pass | Pass | Pass | [RC.2 Windows report](windows/REPORT.md) · 322 passed per version, 25 skips plus one filtered case on Node 20. Maintainer review pending. |
| macOS | Pending | Pending | Pending | Pending | Pending |

## Rebuild and test offline

Use a trusted full Git clone containing both source commits, with LF line endings. Use npm 11.19.1 on Node 24.22.3 for the reference build. The following POSIX commands use a fresh private folder outside the repository. Keep the umask at 022 while creating the source trees. Restrictive source permissions can change npm archive modes.

```sh
set -eu
umask 022
out=$(mktemp -d)
for role in candidate previous; do
  rev=$(node -p "require('./scripts/native-kit/pins.json')['$role'].commit")
  mkdir "$out/$role"
  git archive "$rev" | tar -xf - -C "$out/$role"
  (cd "$out/$role" && npm pack --silent --ignore-scripts --offline)
done
python3 scripts/native-kit/build.py "$out"/candidate/*.tgz "$out"/previous/*.tgz "$out/rebuilt.zip"
cmp "$out/rebuilt.zip" docs/verification/rc.2/mergeproof-rc2.zip
python3 scripts/native-kit/test.py
```

The builder refuses to overwrite an existing file. The tests use temporary directories, including paths with spaces. On Linux, put PowerShell on PATH to exercise the Windows launcher's platform rejection. For the two intended platforms run the corresponding launcher there. Review [local results and limits](results.md) before interpreting coverage.

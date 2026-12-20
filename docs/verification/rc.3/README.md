# RC.3 offline verification

[Download the kit](mergeproof-rc3.zip) · [Tester instructions](../../../scripts/native-kit/rc3/README.md) · [Release evidence](../v0.4.0-rc.3.md) · [Remaining checks](../../releases/v0.4.0.md#rc3--accuracy-and-semantic-verification)

**Unpublished.** Windows and macOS verification is pending. Use a fresh directory. Check the entire ZIP against a trusted copy of this digest before extraction. Old RC.2 results remain useful for comparison but cannot validate this package.

| Input | SHA-256 |
| --- | --- |
| mergeproof-rc3.zip | `44ae8e3f83e6cd3a2f828c2877c814b288ce6da7f9ba451201422d3aac9a8f27` |
| candidate.tgz · 0.4.0-rc.3 | `94471b5713b4413d14123d6c74b00821b5268989ee0c73108e2c07e52a152d17` |
| previous.tgz · 0.4.0-rc.2 | `4711ad72d2a5ef575eef57997e5e62838688185817e348e1ad296a89b280f1a0` |

## Platform procedure

1. Follow the [launcher instructions](../../../scripts/native-kit/rc3/README.md) on native Windows or macOS. Repeat with Node 20, 22, 24 and 26. Keep failures, retries and unavailable versions visible. Record OS version, CPU, emulation, tool versions and date. A missing result stays open.
2. Use a separate clean LF checkout of the [RC.3 package source](https://github.com/Moeeryani/mergeproof/commit/3f9eb4ceb563398e12cc9954c938af3618e1ae77) with the same archives for [full local tests](../../../TESTING.md#local-native-procedure). Run `node scripts/test-local.mjs` and the focused guard, identity and scan tests. Include the real editor, CLI and MCP checks. Record counts, failures, skips and reasons. Keep the composite Action excluded.
3. Review sanitized reports privately with permission. Run the intake checker once for each OS with its actual files. Replace win32 with darwin for macOS. Exit 0 requires the four Node majors. The checker rejects an RC.2 digest in the candidate slot. It cannot authenticate a host, a person or full suite coverage.
4. For a second review use the [RC.3 worksheet](review.md) with **this** package and revision, the [RC.3 replay commands](../../../benchmark/accuracy/rc3/README.md) and `git diff 9b48b9d..3f9eb4c -- skills/mergeproof/scripts`. Verify cap versus hard-limit behavior, shadowing, bounded aliases, service routing, unit metadata, suppression changes and dependency scheduling before reading saved predictions. Keep [production labels](../rc.2/production.md) and [real developer sessions](../../beta.md) separate.

```sh
python3 scripts/native-kit/check-reports.py --rc3 win32 node20.json node22.json node24.json node26.json
```

## Rebuild offline

Use a full checkout with the [pinned revisions](../../../scripts/native-kit/rc3/pins.json), npm 11.19.1 and Node 24.22.3. Run from the repository root. Use a fresh private output folder outside existing npm projects.

```sh
set -eu
umask 022
out=$(mktemp -d)
for role in candidate previous; do
  rev=$(node -p "require('./scripts/native-kit/rc3/pins.json')['$role'].commit")
  mkdir "$out/$role"
  git archive "$rev" | tar -xf - -C "$out/$role"
  (cd "$out/$role" && npm pack --silent --ignore-scripts --offline)
done
python3 scripts/native-kit/build.py --rc3 "$out"/candidate/*.tgz "$out"/previous/*.tgz "$out/rebuilt.zip"
cmp "$out/rebuilt.zip" docs/verification/rc.3/mergeproof-rc3.zip
python3 scripts/native-kit/test.py --rc3
```

Omitting `--rc3` keeps the original RC.2 kit commands available. Never combine the two matrices.

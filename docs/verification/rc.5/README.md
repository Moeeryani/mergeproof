# RC.5 offline verification

[Download the Windows and macOS kit](mergeproof-rc5.zip) · [Tester instructions](../../../scripts/native-kit/rc5/README.md) · [Independent review](review.md) · [Verification](../v0.4.0-rc.5.md)

**Unpublished.** Compare the whole ZIP with a trusted copy of this hash before extracting it in a short, writable path outside existing npm projects. The recorded native Windows results apply to RC.2 only. RC.5 needs fresh reports on both platforms.

| Input | SHA-256 |
| --- | --- |
| mergeproof-rc5.zip | `ea8156399960853859c966030618a4655cd23c3f6ece15d69a3cef2ae28419c6` |
| candidate.tgz · 0.4.0-rc.5 | `68ebe64cf8925f77f2421fd14ece3b4ddce8fccf4e79e191ac9a37b67eec4262` |
| previous.tgz · 0.4.0-rc.4 | `a02531d715acd1b505e596a495a287bdba4dd2a98cc20afc1b736ac9585751b4` |

## Platform procedure

Run the [offline launcher](../../../scripts/native-kit/rc5/README.md) on native Windows or macOS for Node 20, 22, 24 and 26. Record OS, architecture, emulation, date and tool versions. Preserve failures and skipped runs. Use a separate clean LF checkout of [241b420](https://github.com/Moeeryani/mergeproof/commit/241b420a08190401ff6b69ff79c3b365dfd444e4) for the [full local tests](../../../TESTING.md#local-native-procedure), including editor and MCP integration. Exclude the composite Action.

Collect sanitized reports privately with consent. Use the following intake command for Windows and repeat for macOS with darwin. The checker validates fields and pinned digests. It cannot authenticate the host or verify additional testing.

```sh
python3 scripts/native-kit/check-reports.py --rc5 win32 node20.json node22.json node24.json node26.json
```

## Rebuild offline

Use a full checkout, npm 11.19.1 and Node 24.22.3. The kit scripts select the original RC.2 profile by default. Use `--rc4` for RC.4 or `--rc5` for this version.

```sh
set -eu
umask 022
out=$(mktemp -d)
for role in candidate previous; do
  rev=$(node -p "require('./scripts/native-kit/rc5/pins.json')['$role'].commit")
  mkdir "$out/$role"
  git archive "$rev" | tar -xf - -C "$out/$role"
  (cd "$out/$role" && npm pack --silent --ignore-scripts --offline)
done
python3 scripts/native-kit/build.py --rc5 "$out"/candidate/*.tgz "$out"/previous/*.tgz "$out/rebuilt.zip"
cmp "$out/rebuilt.zip" docs/verification/rc.5/mergeproof-rc5.zip
python3 scripts/native-kit/test.py --rc5
```

# RC.4 offline verification

[Download the Windows and macOS kit](mergeproof-rc4.zip) · [Tester instructions](../../../scripts/native-kit/rc4/README.md) · [Independent review](review.md) · [Verification](../v0.4.0-rc.4.md)

**Unpublished.** Compare the whole ZIP with a trusted copy of this hash before extracting it in a short, writable path outside existing npm projects. This package includes the runner patch from 44f2ee7. Earlier RC.3 kit reports do not validate RC.4.

| Input | SHA-256 |
| --- | --- |
| mergeproof-rc4.zip | `8f1432ad24c9e0d8a423566f083286a4e41a9b34ce3218cc2ba56112e52dc8ec` |
| candidate.tgz · 0.4.0-rc.4 | `a02531d715acd1b505e596a495a287bdba4dd2a98cc20afc1b736ac9585751b4` |
| previous.tgz · 0.4.0-rc.3 | `f853a851eb12c143cc32cb2f9ce12aa7f1ce114df13db9b41cfb62d1f6e9300d` |

## Platform procedure

Run the [offline launcher](../../../scripts/native-kit/rc4/README.md) on native Windows or macOS for Node 20, 22, 24 and 26. Record OS, architecture, emulation, date and tool versions. Preserve failures and skipped runs. Use a separate clean LF checkout of [205e63d](https://github.com/Moeeryani/mergeproof/commit/205e63d208a5523af1a0be33101dd10677ceeae4) for the [full local tests](../../../TESTING.md#local-native-procedure), including editor and MCP integration. Exclude the composite Action.

Collect sanitized reports privately with consent. Use the following intake command for Windows and repeat for macOS with darwin. The checker validates fields and pinned digests. It cannot authenticate the host or verify additional testing.

```sh
python3 scripts/native-kit/check-reports.py --rc4 win32 node20.json node22.json node24.json node26.json
```

## Rebuild offline

Use a full checkout, npm 11.19.1 and Node 24.22.3. The kit scripts select the original RC.2 profile by default. Use `--rc3` for RC.3 or `--rc4` for this version.

```sh
set -eu
umask 022
out=$(mktemp -d)
for role in candidate previous; do
  rev=$(node -p "require('./scripts/native-kit/rc4/pins.json')['$role'].commit")
  mkdir "$out/$role"
  git archive "$rev" | tar -xf - -C "$out/$role"
  (cd "$out/$role" && npm pack --silent --ignore-scripts --offline)
done
python3 scripts/native-kit/build.py --rc4 "$out"/candidate/*.tgz "$out"/previous/*.tgz "$out/rebuilt.zip"
cmp "$out/rebuilt.zip" docs/verification/rc.4/mergeproof-rc4.zip
python3 scripts/native-kit/test.py --rc4
```

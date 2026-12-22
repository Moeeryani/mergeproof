# RC.7 offline verification

[Download the Windows and macOS kit](mergeproof-rc7.zip) · [Tester instructions](../../../scripts/native-kit/rc7/README.md) · [Independent review](review.md) · [Verification](../v0.4.0-rc.7.md)

**Unpublished.** Compare the whole ZIP with a trusted copy of this hash before extracting it in a short, writable path outside existing npm projects. The recorded native Windows results apply to RC.2 only. RC.7 needs fresh reports on both platforms.

| Input | SHA-256 |
| --- | --- |
| mergeproof-rc7.zip | `bfab34527fc536e1fa6307d33d5fab976724ded93d7a8ca40ffb08064095cbb4` |
| candidate.tgz · 0.4.0-rc.7 | `e991794e000cffd462ce40406c7c8af02e72438c87454f66d49b31002bbcb78c` |
| previous.tgz · 0.4.0-rc.6 | `48bb3c3d1b84844d4109bcb01d0d0bde03a9aac75efc7697d16385b867fe1985` |

## Platform procedure

Run the [offline launcher](../../../scripts/native-kit/rc7/README.md) on native Windows or macOS for Node 20, 22, 24 and 26. Record OS, architecture, emulation, date and tool versions. Preserve failures and skipped runs. Use a separate clean LF checkout of [a262e6f](https://github.com/Moeeryani/mergeproof/commit/a262e6f198de67d5c84ddefb262f8c9090b4132d) for the [full local tests](../../../TESTING.md#local-native-procedure), including editor and MCP integration. Exclude the composite Action.

Collect sanitized reports privately with consent. Use the following intake command for Windows and repeat for macOS with darwin. The checker validates fields and pinned digests. It cannot authenticate the host or verify additional testing.

```sh
python3 scripts/native-kit/check-reports.py --rc7 win32 node20.json node22.json node24.json node26.json
```

## Rebuild offline

Use a full checkout, npm 11.19.1 and Node 24.22.3. The kit scripts select the original RC.2 profile by default. Use `--rc6` for RC.6 or `--rc7` for this version.

```sh
set -eu
umask 022
out=$(mktemp -d)
for role in candidate previous; do
  rev=$(node -p "require('./scripts/native-kit/rc7/pins.json')['$role'].commit")
  mkdir "$out/$role"
  git archive "$rev" | tar -xf - -C "$out/$role"
  (cd "$out/$role" && npm pack --silent --ignore-scripts --offline)
done
python3 scripts/native-kit/build.py --rc7 "$out"/candidate/*.tgz "$out"/previous/*.tgz "$out/rebuilt.zip"
cmp "$out/rebuilt.zip" docs/verification/rc.7/mergeproof-rc7.zip
python3 scripts/native-kit/test.py --rc7
```

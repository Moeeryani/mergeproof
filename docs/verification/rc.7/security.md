# RC.7 runner and dependency checks

22 December 2026 UTC · [Package pins](../../../scripts/native-kit/rc7/pins.json) · [Alpine inventory](../rc.4/runner-advisories.json) · [Signed index comparison](runner-index.json)

## What the 54 unmatched entries mean

The newly downloaded Alpine v3.25 [main](https://secdb.alpinelinux.org/v3.25/main.json) and [community](https://secdb.alpinelinux.org/v3.25/community.json) feeds have the same SHA-256 values as the pinned assessment. The inventory groups installed subpackages by origin and version in each image. Multiple images share the same base. The 54 unmatched entries describe 16 distinct origin/version pairs for which the feeds give no fix threshold.

- 51 entries represent 15 distinct nonvirtual origins. They cover 59 installed package records across the five images. All 59 match a signed v3.25 x86_64 index by package name, version, origin, architecture and APK checksum field. Examples include alpine-release from alpine-base, scanelf from pax-utils and the CA certificate packages.
- Three entries are copies of .python-rundeps, a locally generated virtual package. Each installed database records zero download and installed sizes, a dependency list and the virtual meta package description. Keep the actual linked libraries in the inventory.

The indexes identify available distribution builds. They cannot establish the absence of a vulnerability, verify the contents of an installed filesystem or cover missing advisories. All 54 entries remain visible in the SecDB result. Review upstream changes before distribution and keep runtime execution opt-in.

## Offline verification

Follow the [runner assessment](../../../TESTING.md#alpine-runner-advisories) first. The companion verifier is specific to this candidate and the five reviewed image IDs. Store each image's raw /lib/apk/db/installed bytes in a private directory as its 64-digit image ID without the sha256 prefix, followed by .db. Preserve newlines. Use the reviewed image's /etc/apk/keys/alpine-devel@lists.alpinelinux.org-6165ee59.rsa.pub as key.pub. Its pinned SHA-256 is `207e4696d3c05f7cb05966aee557307151f1f00217af4143c1bcaf33b8df733f`.

Save [main](https://dl-cdn.alpinelinux.org/alpine/v3.25/main/x86_64/APKINDEX.tar.gz) and [community](https://dl-cdn.alpinelinux.org/alpine/v3.25/community/x86_64/APKINDEX.tar.gz) as main.tgz and community.tgz. Both captured indexes identify v3.25.1-104-ga15ab911108. Retain the exact bytes for replay because the URLs change. Set INVENTORY to that private input directory. Use a trusted checkout, Python 3.10+ and OpenSSL.

```sh
set -eu
python3 -IB scripts/check-runner-index.py "$OUT/runner-review.json" "$INVENTORY" > "$OUT/index.json"
cmp docs/verification/rc.7/runner-index.json "$OUT/index.json"
python3 -IB scripts/test-runner-index.py "$INVENTORY"
```

The verifier checks the pinned image report, database digests, pinned key and Alpine's detached RSA signatures on the compressed indexes using the distribution's legacy SHA-1 format. A missing match returns 1 and invalid input returns 2. The controls rejected eight modified inputs and a missing key. An updated signed index can differ from the historical comparison. Investigate changes before creating a new profile.

## Language dependencies

- Fresh npm audits reported zero listed vulnerabilities in the 340-dependency runner lock and the isolated parser build. All 282 installed JavaScript records matched the shrinkwrap by version, integrity and resolved source. Node 24 rebuilt YAML 2.9.1, Babel parser 7.28.5 and GraphQL 16.15.0 and verified the bundles and notices against the [vendor inventory](../../releases/v0.4.0-vendor.json).
- All six pinned Python hashes matched PyPI release files with no reported vulnerabilities. The requirements file matched in the three Python-based images.
- The installed PHPUnit 13.5.4 PHAR matched SHA-256 `e978f66df57964888cc98c6a7734b4a4cdde7b87110f4a387603ed186c144f0b`. The PHAR and CycloneDX XML signatures validated under fingerprint `D8406D0D82947747293778314AA394086372C20A`. The local keyring has no independent owner certification. Packagist returned five advisory ranges for PHPUnit, none covering 13.5.4, and no other affected matches among 26 listed components.

These are point-in-time checks. Repeat the [dependency procedure](../v0.4.0-rc.2-patched.md#advisory-review) and the inventory before an authorized release.

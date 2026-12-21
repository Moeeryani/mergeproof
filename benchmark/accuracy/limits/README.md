# What a limit comparison can establish

21 December 2026 · [Protocol](PLAN.md) · [Results by Git tree](results.jsonl) · [Candidate source](https://github.com/Moeeryani/mergeproof/commit/68e522f1ea10deebdae3ea3de19aa9f1ff4c1e52)

All archives identify as 0.4.0-rc.3. The prior package at 3f9eb4c hashes to `94471b5713b4413d14123d6c74b00821b5268989ee0c73108e2c07e52a152d17`. The detector build at 68e522f hashes to `fd010c6cc4c25ee3ede44982f869b5b5e7f89ed99df765a1d83789771e16666f`. The [current offline kit](../../../docs/verification/rc.3/README.md) at 44f2ee7 updates the Python and PHP runner recipes and documentation. All skill files are byte-identical to 68e522f. The 51 constructed Git trees each gave the same result in both directions. The harness compared the tree with an actual Git merge. It used the installed packages and read upstream sources as data.

## Pagination

The [14 assertions](../review/labels.jsonl) cover six projects. Each appears once with only two JSON files and once with a standalone JS module translating the [pinned enforcement operation](implementations.json). Both endpoints have the same service token throughout. The operation was recorded in 24b9b47 after pinning the detector and before scoring. The test outcome never appears in the analyzed files.

| Inputs and package | Rejections warned | Rejections missed | False warnings on capped requests | Other accepted requests clear |
| --- | ---: | ---: | ---: | ---: |
| Bare, both builds | 3 | 0 | 6 | 5 |
| With translated code, prior build | 3 | 0 | 6 | 5 |
| With translated code, replacement | 3 | 0 | 0 | 5 |

All three rejections come from Flask-Smorest. The warning is still the inferred raw inequality. The analyzer does not prove that a framework returns HTTP 422. Only the standalone minimum eliminates a suggestion. Other consumers, changing code or insufficient evidence keep the comparison eligible. Declare a hard requirement explicitly. See [discovery limits](../../../docs/discovery.md#product-identity-and-suppressions).

These 28 trees use only two source templates. Five projects clamp and one validates. The experiment measures the effect of providing the precise operation in a supported form. It cannot show whether a production codebase contains that form. Neither the [earlier JSON score](../rc3/README.md) nor its denominator changes. All six projects now count as seen.

## Units and arithmetic

The clamp history originally selected in dae4caa had already been used in the concurrent RC.3 work. The updated [three pins](pins.json) cover 738 commits disjoint from one another and from the 63,274 recorded strings at 3c0852c. Recorded strings do not cover every ancestor. Select new histories for future tuning.

- The [eight unit pairs](units.json) come from compatibility and conversion tests. Both compatible controls retained a warning. Six incompatible pairs moved from REVIEW to PASS. Compatibility here only means the comparison remains eligible. These upstream libraries do not enforce a charge policy. MergeProof does no unit conversion.
- The [15 rounding assertions](rounding.json) use the first five examples of each operation. The constant upper bound of 3 is a control. Each previously unresolved guard became a verified pass. The actual calculated values matched direct Node arithmetic 15/15 and the upstream library 14/15. At line 9, rounding 1.005 to two places with a scaled Math.round yields 1 instead of 1.01 because the product is slightly below 100.5. The translation does not implement the library's decimal algorithm.
- [Authored arithmetic controls](arithmetic.mjs) checked 704 combinations twice, before and after JSON serialization. Each of Node 20, 22, 24 and 26 matched 1,364 finite results and left all 44 non-finite cases unresolved. The [earlier checks](../rc3/boundaries.mjs) retained all 3,168 numeric comparisons and ten boundary controls.

## Reproduce locally

Use a full checkout. Set OUT to a fresh temporary directory and CANDIDATE to the trusted installed package root from the [current kit](../../../docs/verification/rc.3/README.md) or from a verified build of 68e522f. Extract the earlier archive from the Git object below. Verify its SHA-256 against the value above before installing. CACHE and REVIEW hold bare repositories as owner--repository for the [three pins](pins.json) and [six pagination pins](../review/pins.json).

```sh
set -eu
d=benchmark/accuracy/limits
git show 3c0852c:docs/verification/rc.3/mergeproof-rc3.zip > "$OUT/old.zip"
unzip -p "$OUT/old.zip" mergeproof-rc3/candidate.tgz > "$OUT/old.tgz"
echo "94471b5713b4413d14123d6c74b00821b5268989ee0c73108e2c07e52a152d17  $OUT/old.tgz" | sha256sum -c -
python3 scripts/verify-package.py "$OUT/old.tgz" 3f9eb4c --release
npm install --offline --ignore-scripts --no-fund --no-audit --prefix "$OUT/old" "$OUT/old.tgz"
python3 -I -B "$d/verify.py" "$CACHE" "$REVIEW"
python3 -I -B benchmark/accuracy/review/reserve.py "$REVIEW" > "$OUT/labels.jsonl"
cmp benchmark/accuracy/review/labels.jsonl "$OUT/labels.jsonl"
node "$d/arithmetic.mjs" "$CANDIDATE"
node "$d/replay.mjs" "$OUT/old/node_modules/@moeeryani/mergeproof" "$CANDIDATE" > "$OUT/results.jsonl"
cmp "$d/results.jsonl" "$OUT/results.jsonl"
```

Inspect the printed implementation ranges separately. The verifier checks source assertions and prints the evidence for each translation. The choice of equivalent operation still needs human review.

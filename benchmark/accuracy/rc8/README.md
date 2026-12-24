# RC.8 offline historical replay

This is a reproducibility and coverage sample, separate from the [reserved blind cohort](../rc7/INDEPENDENT.md). No classifier thresholds, labels or detector implementation are changed. The labels required for estimating real-world precision are unavailable here.

The two fixed tips are [Click](https://github.com/pallets/click/tree/656c391b60c93f2cb052967f7e9c66a8d678900d) and [Commander.js](https://github.com/tj/commander.js/tree/6d7d1143f1a681dae2116f216cf255212a6208f8). Take the latest 20 first-parent two-parent merges at each tip, with no exclusions for findings, size or conflicts. The runner saves selection before audit. Do not use these projects as a future blind holdout.

Use two complete, disposable bare clones in that order. Install the verified local archive with lifecycle scripts disabled and npm offline. Set ROOT to the installed package directory and OUT to a new directory outside the checkout. Use Node 24 and an isolated Git configuration. The candidate archive SHA-256 is d12670d2fa3d9742ca833505be73da6a4b3301d5b71c85850f55959df095be22.

```sh
mkdir "$OUT"
node benchmark/accuracy/rc8/real.mjs "$ROOT" "$OUT/results" "$CLICK" "$COMMANDER" > "$OUT/observations.jsonl"
node benchmark/accuracy/rc8/verify.mjs "$OUT"
node --test benchmark/accuracy/rc8/verify.test.mjs
```

The runner uses deep, evidence and impact modes against each recorded tree twice. It never runs project code. Check both exit codes. The verifier checks the reports against the selection and recorded digests. It does not authenticate the author or determine whether a change is correct. Historical conflicts describe what replaying the parents encountered. The audited tree is the recorded resolution.

## Results

| Project | PASS | REVIEW | INCOMPLETE | Impact comparisons |
| --- | ---: | ---: | ---: | ---: |
| Click | 18 | 2 | 0 | 800 |
| Commander.js | 9 | 0 | 11 | 114 |

All 40 reports reproduced. Both Click alerts were possible incoming test-function renames. Decorated Python functions are excluded from signature inference. A one-to-one pairing among remaining definitions does not establish identity. Ten Commander.js reports encountered ambiguous error-event providers from mocked subprocesses. One other record had skipped discovery. Nine PASS reports had no impact comparisons, including five with no decision comparisons either. Three PASS reports concerned previously resolved Git conflicts. Keep these limitations visible even when the static verdict is PASS.

Run the [original gate](../rc6/gate.mjs) unchanged on the full 44-case replay. The four original mismatches have no caller or deployment binding. The 48 separate caller controls cannot alter the original denominator. To reproduce the controls for RC.7 and RC.8, copy the RC.7 control driver beside the original in a disposable checkout and change only the package version assertion from 6 + i to 7 + i. Supply the installed RC.7 and RC.8 roots. The frozen pilot, labels, scoring and thresholds remain unchanged.

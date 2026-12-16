# Verification

Run npm test, npm run benchmark and npm run benchmark:controls from a clean checkout. Record versions and skipped suites separately. Follow [runtime instructions](docs/runtime.md) for isolated execution with reviewed images. Test generated checks on both a broken and repaired revision.

Run npm pack in a disposable checkout. Install the archive in an empty prefix and verify the CLI demo, public API and existing deep imports. Compare the editor, MCP, agent skill and CI examples with the same fixture. Exercise Linux, Windows and macOS on supported Node versions. Include Node 20 compatibility while supported by this package. Document what actually ran.

Reproduce the [benchmarks](BENCHMARKS.md). Investigate changes in coverage as well as findings. Keep repository code execution opt-in.

## Release archive regressions

Use a disposable clone with umask 022 set before checkout. From the repository root on Linux, run the following once in each fresh clone. The verifier checks the real archive first, then expects eight deliberately malformed archives to fail. The installation script uses disposable prefixes with spaces under the checkout. It downloads the two previous versions from npm and checks the local candidate over each one.

```sh
archive=$(npm pack --silent)
python3 scripts/check-verifier.py "$archive"
bash scripts/check-install.sh "./$archive"
```

On Windows and macOS follow the [native workflow](.github/workflows/verify.yml). The installation script exercises the editor adapter against an actual global installation. Also test the extension in VS Code with the global npm bin directory on the extension host PATH. Restart VS Code from a shell that can run `mergeproof --version` after changing PATH. Run [the extension smoke test](integrations/vscode/smoke.cjs) with the [synthetic project](integrations/fixture.mjs) as the trusted workspace. The adapter check alone cannot verify editor activation.

## Alpha.1

Run `node --test tests/evidence.test.mjs` for the verdict table, CLI migration, coverage, policy, fingerprints, SARIF and environment comparison. The additional Docker comparison requires MERGEPROOF_DOCKER=1, the pinned Python image and MP_PYTEST pointing to the reviewed pytest image. The test runs unittest in both images and intentionally requires pytest only on the combined revision. Use the [runtime isolation instructions](docs/runtime.md). See [replay instructions](benchmark/review/alpha1/README.md) for the separate historical comparison.

## Alpha.2

Run `node --test tests/business.test.mjs` to check discovery, explicit rules, safe boundaries, combined-only failures, repairs and numeric witnesses. See [the business rule guide](docs/contracts.md#optional-property-checks) for optional adapter dependencies. Set MERGEPROOF_PROPERTIES=1 to enable all three adapter tests. For the complete suite add the [local Docker settings](docs/runtime.md#runner-selection) and run `node --test` with each supported Node executable. Verify the executable when a parent directory supplies npm binaries. Run `node benchmark/review/business.mjs` and `node benchmark/review/holdout.mjs` alongside the contract and source controls. Keep [alpha.2 results](docs/verification/v0.4.0-alpha.2.md) separate from the pinned alpha.1 replay.

# Verification

Use `npm test` for the local suites and accuracy scoring tests. The launcher explicitly selects suites to avoid recursively discovering release drivers. It excludes the composite Action. Run `npm run test:docker` separately on the reviewed Linux environment. The optional property tests still require MERGEPROOF_PROPERTIES=1 and the dependencies below.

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

On Windows and macOS follow the [local native procedure](#beta3). The installation script exercises the editor adapter against an actual global installation. Also test the extension in VS Code with the global npm bin directory on the extension host PATH. Restart VS Code from a shell that can run `mergeproof --version` after changing PATH. Run [the extension smoke test](integrations/vscode/smoke.cjs) with the [synthetic project](integrations/fixture.mjs) as the trusted workspace. The adapter check alone cannot verify editor activation.

## Alpha.1

Run `node --test tests/evidence.test.mjs` for the verdict table, CLI migration, coverage, policy, fingerprints, SARIF and environment comparison. The additional Docker comparison requires MERGEPROOF_DOCKER=1, MP_UNITTEST pointing to the plain Python image and MP_PYTEST pointing to the separate pytest image. The test runs unittest in both images and intentionally requires pytest only on the combined revision. Use the [runtime isolation instructions](docs/runtime.md). See [replay instructions](benchmark/review/alpha1/README.md) for the separate historical comparison.

## Alpha.2

Run `node --test tests/business.test.mjs` to check discovery, explicit rules, safe boundaries, combined-only failures, repairs and numeric witnesses. See [the business rule guide](docs/contracts.md#optional-property-checks) for optional adapter dependencies. Set MERGEPROOF_PROPERTIES=1 to enable all three adapter tests. For the complete suite add the [local Docker settings](docs/runtime.md#runner-selection) and run `node --test` with each supported Node executable. Verify the executable when a parent directory supplies npm binaries. Run `node benchmark/review/business.mjs` and `node benchmark/review/holdout.mjs` alongside the contract and source controls. Keep [alpha.2 results](docs/verification/v0.4.0-alpha.2.md) separate from the pinned alpha.1 replay.

## Alpha.3

Use Node 20 and 24 in clean clones. Enable the Docker and property adapters described above for full coverage. The [impact tests](tests/impact.test.mjs) require Git and Python with the standard library. Check [the supported contracts](docs/guide.md#semantic-dependency-graph) before interpreting a scoped pass.

```sh
node --test tests/impact.test.mjs
node --test
node benchmark/impact.mjs example.html
node scripts/check-impact-browser.cjs example.html
```

The SQLite demo uses a synthetic repository. Supply a fresh output path. The optional final step uses Playwright with offline Chromium and checks navigation, filters and overflow at 1200 and 375 pixels. Install Playwright in a separate test environment and make the module available to Node. Set MP_CHROMIUM to a local Chromium executable or use the default Playwright browser. The script loads the generated HTML directly into an offline page. Use a trusted demo report.

Repeat the [parser build](skills/mergeproof/scripts/vendor/README.md#graphql-parser) and check the diff. Verify the archive and upgrades, including a graph audit from the installed CLI. See [alpha.3 evidence](docs/verification/v0.4.0-alpha.3.md). Keep testing local and skip GitHub Actions.

## Alpha.4

Run the [planning regressions](tests/parallel.test.mjs) and [three-branch demo](benchmark/parallel.mjs) in addition to the full local suites, controlled benchmarks, offline checks and package tests above.

```sh
node --test tests/parallel.test.mjs
npm run demo:parallel
```

The demo must match all twelve temporary Git merge trees. Expect six ordered pairs to pass and six ordered triples to block. The tests compare indexes, refs and object counts before and after scans, exercise both clean and conflicting orders, and check interruptions and limits. For an installed CLI, try `mergeproof watch --once --json` in a disposable checkout. A clean single checkout at the target should report REVIEW with no active inputs. Inspect `gaps`, `excluded`, `untested` and `unattempted` before relying on an order. See the [command guide](docs/guide.md#parallel-changes-and-merge-order) and [verification record](docs/verification/v0.4.0-alpha.4.md).

## Alpha.5

Run the [repair tests](tests/repair.test.mjs) and [controlled repair benchmark](benchmark/repair.mjs) from a clean development checkout. The model tests use disposable loopback HTTP servers with synthetic responses. They need no credentials or external service.

```sh
node --test tests/repair.test.mjs
npm run demo:repair
npm run demo:repair -- --all
```

The benchmark applies each eligible patch to a real merge in a disposable repository and compares the resulting Git tree with the private simulation. Expect 48 repaired cases across six domains and 12 safe cases without a proposal. The tests also check independent generated Node assertions, rejection of a second broken rule, mixed attempts, missing evidence, adapter disagreement, strict model response validation and opt-in boundaries.

For [application verification](tests/repair-runtime.test.mjs), review the test fixtures, local Unix Docker socket, pinned images and [runtime instructions](docs/runtime.md#repair-verification). Set MERGEPROOF_DOCKER=1 and the six image variables from [Docker verification](#docker-verification). Use a local socket without a DOCKER_CONTEXT override. Run `node --test tests/repair-runtime.test.mjs` or the complete `node --test` suite. The six new cases each launch ten containers. The same generated assertion calls a tracked adapter twice on each of five snapshots. Only the unmodified merge should fail. Check the actual attempt histories. Treat skipped tests as unverified.

Repeat on Node 20 and 24 with the optional property adapters enabled. Run all earlier local controls, installation checks and upgrades, including a repair preview from the installed CLI and package API. See [alpha.5 verification](docs/verification/v0.4.0-alpha.5.md).

## Alpha.6

Run [scan regressions](tests/scan.test.mjs) on Node 20 and 24, then repeat the full suites, earlier controls, builds and upgrades. Check the installed CLI and asynchronous API with a known contract violation. Use a private cache outside the repository for opt-in tests. Set aside a quiet machine for the [performance benchmark](benchmark/performance.mjs).

```sh
node --test tests/scan.test.mjs
npm run benchmark:performance
```

The benchmark creates four disposable Git repositories and packs each before timing. Each has two changed files and an unchanged re-export between them. The input sizes are 100, 800, 3,000 and 12,000 TypeScript modules. Compare candidate trees, findings, verdicts, parser misses and omissions as well as elapsed time. Below and at the 3,000-module limit, the reference audit and scan must agree. The 12,000-module case must detect the return-field regression and report incomplete coverage. The benchmark also changes one file and checks that only one parser model and import record miss the cache.

For a manual cancellation check, use a disposable large fixture and a fresh temporary directory. Run the installed scan with a 96 MiB old-space budget, then retry with SIGINT, SIGTERM and `--timeout-ms 350`. Check exit 3, incomplete evidence and cleanup. Compare refs, index bytes, cache contents and sorted Git object identifiers before and after. Background Git maintenance can change loose-object counts without changing identities. See [alpha.6 verification](docs/verification/v0.4.0-alpha.6.md).

## Beta.1

Use [developer experience tests](tests/beta1.test.mjs) with Node 20 and 24. They exercise setup, structured output, a disposable gh substitute, fork and revision guards, IDE diagnostics, MCP and both non-GitHub CI templates with local remotes. No provider credentials are needed. Run other suites locally. To exclude the local composite-action fixture, pass an explicit file list without tests/integrations.test.mjs and separately run the other integration tests as below.

```sh
node --test tests/beta1.test.mjs
node --test --test-name-pattern='MCP stdio|editor |pre-push' tests/integrations.test.mjs
fixture=$(node integrations/fixture.mjs)
node integrations/mcp-smoke.mjs "$fixture"
```

For the SDK test install @modelcontextprotocol/sdk in a disposable development prefix and run the script from a location that can resolve that package, with the project root as the working directory. Use the same synthetic project for the [VS Code host and agent checks](integrations/DISTRIBUTION.md). Connect clients from fresh test profiles. Check the three tool names and the optional audit evidence argument without starting a model session.

Run [offline export checks](scripts/check-offline.mjs) with the verified installed absolute cli.mjs path. Optionally pass an absolute local SARIF 2.1.0 schema path as a second argument and make Ajv 6 available via NODE_PATH. On Linux with user namespaces enabled, run in a new network namespace.

```sh
unshare -Urn node scripts/check-offline.mjs "$CLI" "$SARIF_SCHEMA"
```

Expect PASS, REVIEW, BLOCK, INCOMPLETE and CONFLICT with consistent JSON, HTML, SARIF and local GitHub preview data. Repeat the [impact browser checks](scripts/check-impact-browser.cjs) with a fresh report to exercise filtering, navigation, severity selection and reset offline. See [beta.1 evidence](docs/verification/v0.4.0-beta.1.md).

## Beta.2

Run `npm run benchmark:verify` and `node --test tests/measurement.test.mjs` from the repository root. For an offline browser check, make Playwright available to Node and run `node scripts/check-bench-browser.cjs`. Set `MP_CHROMIUM` to a system Chromium executable if needed. Follow the [replay instructions](benchmark/mergeproof-bench/README.md) to reproduce the Git, SQLite, mutation and tool comparisons. Keep raw input blobs out of the repository.

## Beta.3

### Local native procedure

For the exact RC.2 installation and upgrade check, use the [Windows and macOS kit](docs/verification/rc.2/README.md) after checking its digest. It bundles the same archive pair and installation fixtures for both systems. To test the extracted kit and report intake locally, run `python3 scripts/native-kit/test.py` from the checkout. Use the full source procedure below for broader platform coverage.

Run locally on Windows, macOS and Linux with a full checkout of the tested commit. Use a clean working tree with LF files, Node 20 or newer, npm, Git 2.38+ and Python 3.10+ with SQLite. On Windows use a machine that supports Git symlinks for the full suite. Record the real OS, architecture, tool versions and any skipped tests. Container results on Linux cannot establish native behavior on another OS.

Use the same reviewed candidate and previous archives on each machine. Compare their SHA-256 digests with the verification reports **before running them**. On the build machine, use `npm pack` in a clean checkout with umask 022 and verify the file list, contents and permissions with `python3 scripts/verify-package.py candidate.tgz HEAD --release`. Replace both filenames below with the actual local paths.

```sh
npm run check:native -- "candidate.tgz" "previous.tgz"
node --test tests/handbook.test.mjs tests/playground.test.mjs
npm run playground:verify
npm run benchmark:verify
```

The [native checker](scripts/check-native.mjs) invokes npm offline with scripts disabled, using private temporary prefixes with spaces in their names. It exercises the CLI launcher, global and clean local installation, local upgrade, packaged guides, standalone HTML, demo, editor adapter, MCP and public API. It runs trusted code from the supplied archives. It removes the prefixes on completion and prints a local JSON summary. Omitting the previous archive skips the upgrade. Keep that result separate from a full upgrade test.

For local suites excluding the composite Action, run this command from a shell with Node on PATH. The explicit integration pattern selects MCP, editor and pre-push checks. See the earlier sections for property and isolated Docker options. Verify the test count against the checkout. The optional model tests use a local HTTP stub. In an isolated network namespace keep the loopback interface up. No remote model credentials are required.

```sh
node scripts/test-local.mjs
```

### Offline playground

Open [index.html](examples/playground/index.html) locally. For the optional headless test, make Playwright available to Node and run `node scripts/check-playground-browser.cjs`. Set `MP_CHROMIUM` if using system Chromium. The test loads the document into an offline page, checks all choices in both languages and fails on unexpected requests, script errors or page overflow at mobile and desktop widths.

Edit [the generator](benchmark/playground.mjs), [template](examples/playground/template.html) or [browser code](examples/playground/app.js). Rebuild with `npm run playground:build` only after examining changed outcomes. The generated report includes a script digest and committed observations. See the [private feedback card](docs/beta.md) for voluntary sessions. Never count synthetic checks as developer feedback.

## RC.1

Use the [local native procedure](#beta3), the [frozen interfaces](docs/releases/v0.4.0-freeze.md) and a clean checkout of the candidate. Keep the full Docker suite opt-in. Build reviewed images from the candidate recipes in [the isolation guide](docs/runtime.md#runner-selection). Set MP_NODE and MP_UNITTEST to the plain Node and Python image IDs, MP_JEST and MP_VITEST to the JavaScript image ID, MP_PYTEST to the Python image ID and MP_PHPUNIT to the PHP image ID. With the required default images present, enable MERGEPROOF_DOCKER=1 and MERGEPROOF_PROPERTIES=1 for the full local run. Install the optional property adapters described above in the test environment.

```sh
node scripts/test-local.mjs
node scripts/check-vendor.mjs
node scripts/rc-surface.mjs
npm run benchmark:verify
npm run playground:verify
```

Repeat the API check with the installed package root as its argument. The command imports and runs the reviewed package. To compare legacy behavior, supply two trusted unpacked package roots, each containing its own package.json. Use the archive verifier against the corresponding local Git commit before executing either one.

```sh
node scripts/rc-surface.mjs "$CANDIDATE"
node scripts/check-compat.mjs "$PREVIOUS_03" "$CANDIDATE"
```

For an independent parser build, create a fresh directory outside the checkout. The optional installation and npm audit use the registry. The verification step uses the local lock, esbuild and installed package sources without overwriting the shipped files.

```sh
prefix=$(mktemp -d)
npm install --prefix "$prefix" --ignore-scripts --no-fund --no-audit --save-exact yaml@2.9.1 @babel/parser@7.28.5 graphql@16.15.0 esbuild@0.28.2
npm audit --prefix "$prefix"
node scripts/check-vendor.mjs "$prefix"
npm audit --prefix integrations/runners/javascript
```

The optional JavaScript runner is a separate npm project. Check the actual installed tree as well as the shrinkwrap. A dependency audit result is time-sensitive. If an advisory changes, assess the affected component, rebuild the image and run the four-snapshot and repair regression tests. Do not rewrite the frozen API sample to make a failed check pass.

## RC.2

Use a clean checkout, the [RC.1 checks](#rc1), the [revised runner builds](docs/runtime.md#runner-selection) and the [local installation matrix](#beta3). Confirm the exact CLI package against the tested source before running it. Set CANDIDATE to the absolute path of the reviewed installed package directory. Use a fresh private OUT directory outside the checkout. Resolve both commits locally before starting.

```sh
python3 scripts/verify-package.py "$ARCHIVE" "$SOURCE" --release
python3 scripts/check-verifier.py "$ARCHIVE"
node --test tests/candidate.test.mjs tests/freeze.test.mjs
python3 scripts/check-candidate.py "$CANDIDATE" "$SOURCE" "$TARGET" > "$OUT/merge.json"
```

[The comparison](scripts/check-candidate.py) pins commits, runs Git merge-tree in a disposable bare clone, and compares the installed deep evidence audit and incremental scan to Git. Use a full local clone with both revisions and no Git environment overrides. The CLI receives source first. Git receives target first. Inspect both reports. Exit 0 includes REVIEW. Conflicts take precedence with 2, then BLOCK with 1, then INCOMPLETE with 3. A failed comparison or invalid report exits 4. A matching tree alone says nothing about functional safety.

Repeat the [held-out replay and comparisons](benchmark/mergeproof-bench/README.md) and [performance protocol](#alpha6) separately. Check the [editor package](integrations/DISTRIBUTION.md#vs-code-marketplace-and-open-vsx) with the extracted extension as the development path. Compare its code, manifest, README and license to the checkout. Exercise the SDK with the installed server and a disposable fixture. For a standalone skill check, run these commands from the verified source commit.

```sh
git archive --format=zip -o "$OUT/skill.zip" HEAD skills/mergeproof
unzip -q "$OUT/skill.zip" -d "$OUT/skill"
diff -r skills/mergeproof "$OUT/skill/skills/mergeproof"
node "$OUT/skill/skills/mergeproof/scripts/cli.mjs" demo --evidence --counterexamples --html "$OUT/checkout.html"
```

On a fresh [checkout fixture](integrations/fixture.mjs), run the [guide examples](docs/guide.md#guided-review-and-reports) with private output paths. For the [generated contracts](docs/extensions.md), use the fixture’s local main branch as the target. Expect a block while generating the files. Verify both tests fail on a committed merge with price 106 and limit 102, then pass after committing a restoration of the limit to 108. Do this only inside the disposable repository.

### Docker verification

Run one Node version at a time per local Linux Docker engine. Use a host that reaps exited child processes. If Docker stops responding, stop the matrix on that engine. Restore the service or use a [fresh local guest](docs/verification/v0.4.0-rc.2-docker.md#fresh-linux-environment) with its own daemon and storage. Recheck the images and rerun the entire affected Node version. The [test driver](scripts/test-docker.mjs) needs the two patched plain targets and all three reviewed optional images from [runner selection](docs/runtime.md#runner-selection). No images are downloaded by the driver.

After reviewing the image IDs and confirming the local socket, use the following commands with the corresponding Node version on PATH. Replace the socket path for rootless installations if necessary.

```sh
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT DOCKER_TLS DOCKER_TLS_VERIFY DOCKER_CERT_PATH
docker info --format '{{.ServerVersion}}'
export MP_NODE="$(docker image inspect --format '{{.Id}}' mp-node)"
export MP_UNITTEST="$(docker image inspect --format '{{.Id}}' mp-unit)"
export MP_JEST="$(docker image inspect --format '{{.Id}}' mp-js)"
export MP_VITEST="$MP_JEST"
export MP_PYTEST="$(docker image inspect --format '{{.Id}}' mp-pytest)"
export MP_PHPUNIT="$(docker image inspect --format '{{.Id}}' mp-phpunit)"
node scripts/test-docker.mjs
```

Require exit 0 and 13 passes on **each** of Node 20, 22, 24 and 26. These cover one discovery probe, one Python environment comparison, six repair cases and five runner cases. The driver uses one test file at a time and checks image availability first. It rejects remote sockets, context overrides and missing image IDs. A skipped or partial matrix cannot satisfy this gate. The broader `node scripts/test-local.mjs` also uses serial test files when MERGEPROOF_DOCKER=1.

The synthetic repositories created by the test fixture, CLI demo and OpenAPI comparison disable automatic Git maintenance locally. This keeps Git from detaching unnecessary maintenance processes during rapid commits. It does not change global Git settings, repair a failed daemon or remove existing orphaned processes.

### Alpine runner advisories

After selecting the reviewed local IDs above, save current [main](https://secdb.alpinelinux.org/v3.25/main.json) and [community](https://secdb.alpinelinux.org/v3.25/community.json) Alpine SecDB files in a private directory. Record their download date. Use the branch matching the images when updating the pinned bases.

```sh
node scripts/check-runner-advisories.mjs "$OUT/main.json" "$OUT/community.json" > "$OUT/runner-review.json"
```

This local check uses the same Docker socket and runner variables as the Docker tests. It reads each distinct image’s Alpine release and installed APK database, groups subpackages by origin and version, and uses the image’s own `apk version -t` for each matching fix threshold. The containers have networking disabled and receive no checkout. Use trusted images only.

- Exit 0 means no matched version fell below a recorded fix.
- Exit 1 means at least one installed version fell below a fix. Review `belowFixed` for the origin, versions and advisory IDs.
- Exit 2 means verification could not finish. Check the feeds, Docker socket, image IDs and inventory before retrying.

Keep the image IDs and feed hashes with the result. Check `unmatched` separately. A missing feed entry gives no assurance about that package. Repeat the language dependency and signature checks in the [patched runner report](docs/verification/v0.4.0-rc.2-patched.md#advisory-review) separately.

## RC.3

Use the [pinned verification kit](docs/verification/rc.3/README.md) and [independent worksheet](docs/verification/rc.3/review.md). Its candidate is 44f2ee7 and previous package is 9b48b9d. Use a full local checkout containing the verification scripts. Check the archives and install into fresh prefixes as shown in the worksheet. Keep all checks local and exclude the composite Action.

1. Run the [native procedure](#local-native-procedure) and [Docker procedure](#docker-verification) separately on each supported Node major. Keep results for each host separate. Save any skipped checks and reasons. For Linux kit regression testing, use `python3 scripts/native-kit/test.py --rc3` with PowerShell and sh available. Omitting the flag selects the previous kit.
2. Run the [accuracy comparisons](benchmark/accuracy/rc3/README.md#reproduce) against both installed archives. Require identical trees, guard states and recorded outcomes. Check the [historical replay](benchmark/mergeproof-bench/README.md) and [performance benchmark](#alpha6) separately. The original beta.2 observations stay frozen.
3. Repeat the [package, integrations and candidate checks](#rc2) with CANDIDATE set to the installed RC.3 root. Set SOURCE to the actual feature revision and TARGET to the current main revision. Inspect findings, gaps, unresolved inputs and tree agreement even on exit 0.
4. Use `python3 scripts/native-kit/check-reports.py --rc3` followed by the platform and four report paths as shown in the kit. Linux launcher rejection and simulated reports provide no Windows or macOS evidence.

## RC.4

Use the [RC.4 kit](docs/verification/rc.4/README.md), [review procedure](docs/verification/rc.4/review.md) and [accuracy comparison](benchmark/accuracy/rc4/README.md#reproduce-offline). Verify candidate 205e63d and previous package 44f2ee7 against the kit hashes. Exclude the composite Action. Use local disposable Git repositories, fresh installation prefixes and a new cache.

1. Use the [local procedure](#local-native-procedure) with each Node version. Run `python3 scripts/native-kit/test.py --rc4` and use `--rc4` for the builder and intake checker. The RC.3 kit tests the previous pair.
2. Follow the [Docker procedure](#docker-verification) on reviewed local images with the patched Kerberos floor. Verify the [Alpine feeds](#alpine-runner-advisories) and exact IDs before relying on a runner assessment. Never use the superseded Python or PHP images.
3. Follow [RC.2 checks](#rc2) with CANDIDATE set to the RC.4 installation and source and target set to the two actual Git tips. Verify the archive against the package commit and compare the installed audit and scan with Git on a clean checkout. Repeat the [performance protocol](#alpha6).
4. Reproduce the [deep benchmarks](benchmark/mergeproof-bench/README.md) with the existing `--rc3` history profile. Run the [51 limits controls](benchmark/accuracy/limits/README.md) with RC.4 as CANDIDATE. For the [prior numeric checks](benchmark/accuracy/rc3/README.md#reproduce) append `--rc4` to rc3/replay.mjs and rc3/relationships.mjs when RC.4 replaces RC.3. Keep the review/replay.mjs expectation flag at `--rc3`.

## RC.5

Use the [offline kit](docs/verification/rc.5/README.md) and [independent review procedure](docs/verification/rc.5/review.md) for candidate 241b420 and previous 205e63d. Pass `--rc5` to the native builder, tests and intake checker. Keep the [Windows results for RC.2](docs/verification/rc.2/windows/REPORT.md) separate.

1. Run the [local matrix](#local-native-procedure) and [container tests](#docker-verification) on each Node major. Exclude the composite Action. Keep failure logs, skipped checks, runner IDs and [inventory coverage](#alpine-runner-advisories).
2. Run the [offline comparison](benchmark/accuracy/rc5/README.md#reproduce-offline). Include all four incomplete decisions in the original denominator. Check the negative controls with `node --test tests/pagination-evidence.test.mjs tests/service-routing.test.mjs`.
3. Repeat [RC.4 steps 3 and 4](#rc4) with the new installed candidate, both current tips and the same historical expectations. Append `--rc5` in place of `--rc4` to the two numeric scripts. For the earlier routing projection use `node benchmark/accuracy/rc4/routes.mjs "$RC3" "$RC5" --rc5` with the patched RC.3 baseline and compare its output to rc4/routes.jsonl. No expected results change.
4. Verify `python3 scripts/verify-package.py "$KIT/candidate.tgz" HEAD --release` and `python3 scripts/check-candidate.py "$RC5" HEAD origin/main` from the clean feature checkout. Inspect both coverage views and Git tree equality.

## RC.6

Use the [offline kit](docs/verification/rc.6/README.md) with candidate 51e9e31 and previous 241b420. The kit scripts accept `--rc6`. Keep earlier native results with their original pins. Verify every archive before installation.

1. Run the [local matrix](#local-native-procedure) and [Docker matrix](#docker-verification) separately on Node 20, 22, 24 and 26. Exclude the composite Action and use the pinned images with [Alpine checks](#alpine-runner-advisories). Retain skips, timeouts and daemon evidence.
2. Run the [review worksheet](docs/verification/rc.6/review.md) and [history and operation comparison](benchmark/accuracy/rc6/README.md#reproduce-offline). Compare tree IDs and full results. Do not count a resolved historical tree as a clean automatic reconstruction.
3. Repeat [RC.5 step 3](#rc5) with RC6 as candidate. Use `--rc6` on the two RC.3 numeric drivers and the RC.4 and RC.5 comparison drivers. Keep RC.2, patched RC.3 and RC.4 baselines respectively. Preserve the `--rc3` expectation profile for the earlier review and historical checks.
4. Run `python3 scripts/verify-package.py "$KIT/candidate.tgz" HEAD --release` and `python3 scripts/check-candidate.py "$RC6" HEAD origin/main` in the clean feature checkout. Review both views for coverage gaps and verify Git tree equality whenever either tip changes.

### RC.7

Use the [offline kit](docs/verification/rc.7/README.md), [review worksheet](docs/verification/rc.7/review.md) and [freeze](docs/releases/v0.4.0-freeze.md). Exclude GitHub Actions, publication and unapproved external communication.

1. Repeat the [local suite](#local-native-procedure) on Node 20, 22, 24 and 26. Run [Docker separately](#docker-verification) with the reviewed images. Preserve all failed or interrupted attempts and check each guest's container list and final exit status.
2. Repeat the [RC.6 checks](#rc6) with the new candidate. Select `--rc7` for the native scripts, RC.3 numeric and relationship drivers, RC.4 routes, RC.5 replay and RC.6 history, operations and boundaries. Keep RC.3 expectations for historical deep checks. Follow the [exact comparisons](benchmark/accuracy/rc7/README.md#reproduce-the-checks) and [performance protocol](#alpha6).
3. Run the [authored caller controls](docs/verification/rc.7/review.md#reproduce-offline) offline. The raw 44-case gate remains unchanged. Verify [pilot selection](benchmark/accuracy/rc7/INDEPENDENT.md) with metadata only. Keep the held-out histories out of detector runs until labels are independently locked.
4. Verify the [signed index evidence](docs/verification/rc.7/security.md) alongside Alpine SecDB, dependency audits, parser rebuilds and the PHPUnit signatures. Rebuild the ZIP byte for byte and repeat the installed comparison anytime either Git tip moves.

```sh
python3 scripts/verify-package.py "$KIT/candidate.tgz" HEAD --release
python3 scripts/check-candidate.py "$RC7" HEAD origin/main
```
## Windows local packaging

Use a clean checkout and a fresh archive path. If npm on Windows writes the CLI as 0644, the following procedure restores the executable bit only after validating every blob against Git. The second verification also checks modes. Keep the original archive as evidence.

```powershell
$raw = npm.cmd pack --offline --ignore-scripts --silent
python scripts/pack-windows.py $raw candidate.tgz HEAD
python scripts/check-verifier.py candidate.tgz
npm.cmd run check:native -- candidate.tgz previous.tgz
```

Provide a reviewed previous archive. Install the candidate separately into an empty prefix with offline npm and disabled lifecycle scripts. Run `node scripts/check-frameworks.mjs <prefix>` for Express, Flask and FastAPI route collisions and repairs in both merge directions. These are synthetic repositories. The independent pilot still needs external review.

The performance reference uses a 1536 MiB Node heap so deep audit can select all 12000 eligible modules. The 384 MiB worker should return INCOMPLETE with 9000 omissions at that size. The expanded worker should select every module and return REVIEW before repair and PASS after it. Measure time on an idle host before interpreting target misses.

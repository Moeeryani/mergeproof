# Contribute a clean merge that breaks

See the [detector and plugin guide](docs/handbook.md) or [دليل تطوير الكواشف والإضافات](docs/handbook.ar.md). The [credit example](examples/credit-check.mjs) and [its tests](tests/handbook.test.mjs) are a small starting point. For the five interactive examples, edit the generator or the playground template and script, run `npm run playground:build`, inspect the resulting changes and run `npm run playground:verify`.

Build a minimal synthetic example with a common ancestor and two branches. Include an assertion for each parent, the combined result, a working fix and a nearby safe example. Explain what Git saw and what a user would experience. Avoid private source, logs or credentials.

Use Node 20+ and Git 2.38+. Run `npm test`, `npm run demo` and `npm run benchmark` from the root. No dependency install is required. Add regression coverage in tests and document any changes to verdicts, inspection limits or available checks. Keep automated results separate from agent judgment. Submit a focused pull request with the commands and observed outcomes.

For discovery changes, include a pair where both branches pass in isolation, a safe boundary case and a counterexample where values only coincide. Include project and commit IDs for openly licensed examples where appropriate. Review [the public benchmark methodology](benchmark/PUBLIC.md) before updating pinned results.

The Docker test is opt-in. After reviewing [the runtime requirements](docs/runtime.md), run `MERGEPROOF_DOCKER=1 npm test`.

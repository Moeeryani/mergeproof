# Verification

Run npm test, npm run benchmark and npm run benchmark:controls from a clean checkout. Record versions and skipped suites separately. Follow [runtime instructions](docs/runtime.md) for isolated execution with reviewed images. Test generated checks on both a broken and repaired revision.

Run npm pack in a disposable checkout. Install the archive in an empty prefix and verify the CLI demo, public API and existing deep imports. Compare the editor, MCP, agent skill and CI examples with the same fixture. Exercise Linux, Windows and macOS on supported Node versions. Include Node 20 compatibility while supported by this package. Document what actually ran.

Reproduce the [benchmarks](BENCHMARKS.md). Investigate changes in coverage as well as findings. Keep repository code execution opt-in.

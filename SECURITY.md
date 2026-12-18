# Security

Use GitHub private vulnerability reporting if enabled or contact the maintainer privately via their GitHub profile before disclosing sensitive details. Do not attach private repositories or raw reports to public issues.

Use current patched Git and Node versions. Audit in a trusted local clone. Use a disposable sandbox for unfamiliar repositories. Repository content can be misleading or resource-intensive. Default audits read Git objects without executing candidate code. The optional [Docker test](docs/runtime.md) executes code and sends tracked regular files to the configured Docker engine. Use only on reviewed projects with a trusted local daemon. PR mode contacts GitHub through your authenticated gh installation. Agent use can send context to the configured model provider. Review agent permissions and commands before running tests.

[Incremental scans](docs/guide.md#incremental-scans-and-resource-limits) keep no persistent cache by default. An opted-in index can contain source literals and internal names. Use a dedicated trusted directory outside all worktrees. Never load another party's cache. Checksums detect accidental corruption only. Worker limits are resource controls and provide no security isolation.

[Repair previews](docs/guide.md#repair-previews-and-regression-tests) may include sensitive patch context and change a business restriction. Review them privately. Only enable verification for trusted repositories and a trusted local Docker socket. Optional model requests send limits or counts to the selected server. Review the endpoint and its logging policy before enabling sharing. Keep API keys out of URLs. Model output is untrusted.

The [GitHub write path](docs/guide.md#github-review-delivery) requires explicit flags. Preview locally, verify the base repository and approve the destination separately before sending anything. Use trusted code, an isolated checkout and minimal permissions. Never run repository-controlled scripts or pipelines with a write token. Inline annotations expose path and rule metadata. Checks and comments are separate requests with no automatic rollback or retry.

Reports can contain commit IDs, internal paths, schema names and policy details. Store them privately. A review verdict never grants permission to deploy or merge.

## Reviewing the release candidate

Verify the package against the reviewed commit before executing it. Check the [bundled parser inventory](docs/releases/v0.4.0-vendor.json) with `node scripts/check-vendor.mjs`. The package contains offline parser bundles and their license notices, with no npm runtime dependencies. Review the separate [optional runner recipes](docs/runtime.md#runner-selection) before building images. An audit of the CLI package alone cannot cover packages inside Docker. Build the patched plain and optional images from the RC.2 recipes. Check the [Alpine inventories](TESTING.md#alpine-runner-advisories) and language dependencies. Rootless engines can ignore resource flags without cgroup delegation. Verify the effective limits on the engine that will run the tests.

The trusted machine, repository configuration, Git and Docker installations, optional callbacks and approved image are part of the trust boundary. Disable unnecessary integrations and restrict access to local caches, archives and reports. A clean dependency audit only covers the queried packages and known advisories at the time of the check.

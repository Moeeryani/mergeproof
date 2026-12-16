# Security

Use GitHub private vulnerability reporting if enabled or contact the maintainer privately via their GitHub profile before disclosing sensitive details. Do not attach private repositories or raw reports to public issues.

Use current patched Git and Node versions. Audit in a trusted local clone. Use a disposable sandbox for unfamiliar repositories. Repository content can be misleading or resource-intensive. Default audits read Git objects without executing candidate code. The optional [Docker test](docs/runtime.md) executes code and sends tracked regular files to the configured Docker engine. Use only on reviewed projects with a trusted local daemon. PR mode contacts GitHub through your authenticated gh installation. Agent use can send context to the configured model provider. Review agent permissions and commands before running tests.

[Incremental scans](docs/guide.md#incremental-scans-and-resource-limits) keep no persistent cache by default. An opted-in index can contain source literals and internal names. Use a dedicated trusted directory outside all worktrees. Never load another party's cache. Checksums detect accidental corruption only. Worker limits are resource controls and provide no security isolation.

[Repair previews](docs/guide.md#repair-previews-and-regression-tests) may include sensitive patch context and change a business restriction. Review them privately. Only enable verification for trusted repositories and a trusted local Docker socket. Optional model requests send limits or counts to the selected server. Review the endpoint and its logging policy before enabling sharing. Keep API keys out of URLs. Model output is untrusted.

The [GitHub write path](docs/guide.md#github-review-delivery) requires explicit flags. Preview locally, verify the base repository and approve the destination separately before sending anything. Use trusted code, an isolated checkout and minimal permissions. Never run repository-controlled scripts or pipelines with a write token. Inline annotations expose path and rule metadata. Checks and comments are separate requests with no automatic rollback or retry.

Reports can contain commit IDs, internal paths, schema names and policy details. Store them privately. A review verdict never grants permission to deploy or merge.

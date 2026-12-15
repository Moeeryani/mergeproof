# Security

Use GitHub private vulnerability reporting if enabled or contact the maintainer privately via their GitHub profile before disclosing sensitive details. Do not attach private repositories or raw reports to public issues.

Use current patched Git and Node versions. Audit in a trusted local clone. Use a disposable sandbox for unfamiliar repositories. Repository content can be misleading or resource-intensive. Default audits read Git objects without executing candidate code. The optional [Docker test](docs/runtime.md) executes code and sends tracked regular files to the configured Docker engine. Use only on reviewed projects with a trusted local daemon. PR mode contacts GitHub through your authenticated gh installation. Agent use can send context to the configured model provider. Review agent permissions and commands before running tests.

Reports can contain commit IDs, internal paths, schema names and policy details. Store them privately. A review verdict never grants permission to deploy or merge.

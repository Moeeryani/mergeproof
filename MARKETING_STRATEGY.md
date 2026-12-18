# Marketing strategy

> Git says your branches merge cleanly. MergeProof checks whether they still work together.

Start with maintainers who have seen a green PR break after integration. Show a small reproducible failure, ask the reader to run it locally, then invite a safe counterexample. For parallel-agent users, show two committed tips. For platform teams, explain how the evidence complements a queue. Use the [comparison guide](DIFFERENTIATION.md) for objections.

## Search and editorial calendar

Each week after an approved launch, produce one canonical guide and adapt a short example for the channel. These are proposed pages.

| Week and search intent | Working title and demonstration | Distribution and next step |
| --- | --- | --- |
| 1 · Git merge clean but tests fail | Why two passing branches break checkout, with four snapshots | README and Show HN, run the demo |
| 2 · semantic merge conflict example | Tree conflicts versus broken business rules, including a safe pair | DEV and an eligible Git community, submit a case |
| 3 · GitHub merge queue checks | Which assertion catches the change? Run the same queue with and without a contract | CI maintainers, volunteer for a second run |
| 4 · parallel agent branches | Audit two committed agent branches before merging | Editor and agent communities, report a missed interaction |

Use a stable descriptive URL, unique title, short answer, copyable commands, version and limitations above the fold. Caption videos and provide a transcript and alt text. Link each guide to installation, evidence, a related guide and the [case template](.github/ISSUE_TEMPLATE/case.md). For published bilingual pages use reciprocal en/ar language links, self-canonicals, RTL Arabic text and LTR command blocks. Verify indexability, sitemap, mobile rendering and links. Use excerpts and canonical links for syndicated copies.

Review search queries, impressions, clicks and volunteered completions monthly. If impressions grow without clicks, rewrite the title around the failure. If clicks grow without reproductions, retest the setup on a clean machine. Update old examples on releases. Keep a dated correction log.

## Distribution sequence

GitHub source and verified npm versions come first. Reuse the [English and Arabic launch kit](docs/launch.md). During 0.4 beta validate Action permissions, editor packaging, skill and MCP paths. At approved stable coordinate GitHub Marketplace, VS Code Marketplace, Open VSX, Homebrew, GHCR and agent directories per the [plan](docs/releases/v0.4.0.md). For each listing record owner, version, install smoke result, support link and rollback. Announce only verified listings. Follow the [playbook](LAUNCH_PLAYBOOK.md) and [metrics](SUCCESS_METRICS.md).

See [Marketing strategy and editorial plan](MARKETING.md#4-marketing-strategy-and-editorial-plan) in the standalone marketing plan.

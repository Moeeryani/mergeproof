# Local integrations and distribution preparation

Use [the guided review](../docs/guide.md#guided-review-and-reports) or inspect [GitHub payloads](../docs/guide.md#github-review-delivery) locally. Sending a PR comment, creating a Check, publishing a listing and publishing a package are separate operations. None is part of local verification.

## GitHub Marketplace draft

**MergeProof** compares two local Git revisions, including clean merges. Review candidate contracts, evidence gaps and Git conflicts in the job summary. Save the private SARIF output for follow-up. A clean result covers only the selected checks.

The [existing composite action](../action.yml) expects a trusted, pinned distribution, Node 20+, Git 2.38+, a base checkout with full history and explicit source and target commits. Give it read access only. The job summary and temporary report are its outputs. It has no publishing step. Keep write tokens separate, especially for untrusted contributions. Do not use privileged jobs to check out and execute PR content.

Before an approved listing, verify repository eligibility, the action name and owner, reserved names and brand permissions, licensing, support and [security reporting](../SECURITY.md). Pin and review the exact distribution commit. Disclose the local-only testing scope, commit comparison direction, required toolchain and [exit codes](../skills/mergeproof/SKILL.md). Keep listings, release tags and hosted validation pending separate owner direction.

## GitLab and Bitbucket

The [GitLab template](ci/gitlab.yml) expects a same-project detached merge request pipeline. It rejects missing or different source and target project IDs. The [Bitbucket template](ci/bitbucket.yml) expects a same-repository pull request pipeline with the source SHA in BITBUCKET_COMMIT. Enable it only for same-repository PRs. The template cannot independently authenticate the origin or fork relationship. Neither template should receive write credentials or protected secrets.

Use trusted configuration and a reviewed CLI on PATH. Both examples validate the destination branch name, fetch the target ref from a verified origin and compare the source SHA against FETCH_HEAD. Use an isolated checkout with full history and read-only fetch credentials. These examples keep the original deep audit verdicts. They audit committed inputs even if the provider checked out a synthetic merge. Check provider ref availability, target freshness and exit-code handling before adoption. [Local tests](../tests/beta1.test.mjs) execute the script lists against disposable local remotes without hosted services.

## VS Code Marketplace and Open VSX

The [extension](vscode/README.md) uses the CLI already installed by the developer. Prepare one VSIX for local verification with a reviewed version of @vscode/vsce on PATH.

```sh
cd integrations/vscode
vsce package --no-dependencies --out /tmp/mergeproof-review.vsix
```

Inspect the VSIX metadata, manifest, README, license and extension code. Verify the MIT text matches the root license. Test both commands and clearing Problems in an isolated extension host. Restrict activation to explicit commands in one trusted local folder. The smoke test requires the [synthetic checkout](fixture.mjs) and a matching CLI on PATH.

Before public distribution confirm publisher and namespace ownership in each registry, version eligibility, CLI availability and compatibility, repository and support links, licensing and the native platform matrix. Reserve a registry-compatible version at release time. The development prerelease identifier is for local packaging. Do not register a publisher, issue a token, sign or upload as part of this test.

## Agents

Use the [stdio configuration](../docs/guide.md#local-agent-connections) with trusted absolute paths. The [SDK test](mcp-smoke.mjs) connects locally and checks doctor, audit, graph and structured evidence against the synthetic checkout. Agent configuration is independent of registry distribution.

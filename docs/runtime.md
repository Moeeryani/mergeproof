# Optional isolated test

Use only with reviewed repositories and an explicit decision to run their code. The default audit never executes a project test. The `--check` option runs one committed test on the common ancestor, target, source and candidate. The test file must be identical in all four. No project installation runs.

```sh
docker pull node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498
npm run demo:discover -- --docker
mergeproof audit feature main --deep --check tests/cart.test.cjs --json
```

Use a local Linux Docker engine. The CLI requires the pinned image locally. It sends tracked regular files over stdin to fresh non-root containers. Each has networking disabled, a read-only root, a temporary 48 MB working directory, no host mounts, no added credentials, no Linux capabilities, one CPU, 256 MB RAM and 64 processes. Each child process gets 40 seconds with a 60 second container deadline. Output is suppressed. Recorded statuses are available in `runtime.states`.

A test passing on the target and failing on the candidate blocks the recommendation. If both parents passed, investigate a combination failure. Reproduce independently to rule out flaky tests, missing dependencies or resource limits. A failed target weakens the baseline. Runner errors, changed tests and unsupported snapshots produce gaps. Symlinks, submodules and snapshots with over 3,000 entries are unsupported. Shared inspection limits still apply.

Containers cannot remove every risk. Avoid untrusted code on sensitive hosts. Review the Docker context, tracked secrets, test imports and image before opting in. A remote Docker daemon would receive the snapshots.

## Runner selection

Node and Python unittest default to pinned images based on the test extension. Preload the Python image with the digest in scripts/runtime.mjs. Optional Jest, Vitest, PHPUnit and pytest adapters require reviewed local images. The sample Dockerfiles install runner dependencies during build, which requires network access. The PHP image includes Python for the launcher. Pin and review transitive dependencies before distributing any image. No dependencies are installed during the audit.

```sh
docker build -f integrations/runners/python.Dockerfile -t mp-pytest integrations/runners
id=$(docker image inspect --format '{{.Id}}' mp-pytest)
mergeproof audit feature main --deep --check test_cart.py --runner pytest --image "$id" --repeat 2
```

Repeat accepts 1–3 attempts per snapshot. Different statuses mark the evidence unstable. A consistent failing exit can reflect setup errors. Inspect the test independently. Image IDs and digests identify content and do not establish trust. To enable optional repository tests set MERGEPROOF_DOCKER=1 and MP_JEST, MP_VITEST, MP_PHPUNIT and MP_PYTEST to the corresponding local image IDs.

## Repair verification

The [repair command](guide.md#generate-and-run-a-regression) adds a fifth snapshot for the simulated patch. It overlays an identical generated test on each tree and requires two or three matching attempts. A test file or result marker collision prevents verification. Use a reviewed local Unix socket with no DOCKER_CONTEXT override. Review the full snapshots and the optional application adapter before enabling `--verify`. Model sharing is a separate opt-in.

## Local annotations

`mergeproof pr 42 --deep --annotations warnings.txt` writes escaped GitHub workflow command lines to a fresh file. Inspect it locally before using it in a trusted workflow. The file includes gaps and conflicts. No comment, workflow or check is created automatically. File paths can refer to unchanged consumers.

Use `--draft review.md` for an optional local PR review draft. It includes pinned commit IDs and a bounded summary. Review the content, internal paths, record keys and identifiers before sharing. MergeProof never posts it to GitHub automatically.

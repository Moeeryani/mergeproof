# Optional isolated test

Use only with reviewed repositories and an explicit decision to run their code. The default audit never executes a project test. The `--check` option runs one committed test on the common ancestor, target, source and candidate. The test file must be identical in all four. No project installation runs.

```sh
docker build --no-cache --target plain -f integrations/runners/javascript.Dockerfile -t mp-node integrations/runners
# Review the built image and its installed packages before selecting it.
export MP_NODE="$(docker image inspect --format '{{.Id}}' mp-node)"
npm run demo:discover -- --docker
mergeproof audit feature main --deep --check tests/cart.test.cjs --json
```

Use a local Linux Docker engine. The CLI requires the pinned image locally. It sends tracked regular files over stdin to fresh non-root containers. Each has networking disabled, a read-only root, a temporary 48 MiB working directory, no host mounts, no added credentials and no Linux capabilities. MergeProof requests one CPU, 256 MiB RAM and 64 processes. A rootless engine without cgroup delegation may accept these flags while leaving the host limits in effect. Check `docker info` and the effective limits before relying on them. Leave execution off if required limits cannot be enforced. Each child process gets 40 seconds with a 60 second container deadline. Output is suppressed. Recorded statuses are available in `runtime.states`.

A test passing on the target and failing on the candidate blocks the recommendation. If both parents passed, investigate a combination failure. Reproduce independently to rule out flaky tests, missing dependencies or resource limits. A failed target weakens the baseline. Runner errors, changed tests and unsupported snapshots produce gaps. Symlinks, submodules and snapshots with over 3,000 entries are unsupported. Shared inspection limits still apply.

Containers cannot remove every risk. Avoid untrusted code on sensitive hosts. Review the Docker context, tracked secrets, test imports and image before opting in. A remote Docker daemon would receive the snapshots.

## Runner selection

RC.2 requires a reviewed image for every runner. The test extension still selects Node or unittest. Set MP_NODE or MP_UNITTEST to the full local SHA-256 image ID in a trusted shell, or pass an explicit immutable image with `--image` (library option `image`). Explicit selection takes precedence. Missing or mutable defaults stop execution. Never source image settings from the project being tested.

Earlier default base images contained BusyBox 1.38.0-r9. Pulling the pinned upstream digest alone no longer prepares a runner. The plain build targets upgrade Alpine packages and enforce minimum fixed versions for BusyBox and, on Python, SQLite. Python builds also upgrade pip from the hashed requirements. Build with network access from the reviewed `integrations/runners` directory. No install or pull happens during the audit.

- The JavaScript build adds Jest 30.5.2 and Vitest 5.1.2 using npm ci with lifecycle scripts disabled. Both run one worker at a time.
- The pytest build adds the remaining hash-checked wheels. Keep the plain unittest image separate so checks can distinguish missing dependencies.
- The PHPUnit build uses the same Python base with Alpine PHP 8.5 extensions. Use BuildKit with Dockerfile frontend 1.6 or newer. The builder downloads the PHPUnit 13.5.4 PHAR over HTTPS and verifies its pinned SHA-256 before the version check. The image launcher disables test history because the directory containing the PHAR is read-only during a run. When updating, confirm the checksum against the [upstream release](https://phar.phpunit.de/) and review the dependency inventory.

For the Python and PHP images, require krb5-libs 1.22.5-r0 or newer on Alpine 3.25. Older local layers can predate the security fix even with the same base digest. Rebuild regularly. Record each immutable ID, check the installed package inventory against Alpine main and community advisories, and review language dependencies before use. OS package selection depends on the build date. Leave execution disabled if the image is unsuitable.

```sh
docker build --no-cache --target plain -f integrations/runners/python.Dockerfile -t mp-unit integrations/runners
docker build --no-cache -f integrations/runners/javascript.Dockerfile -t mp-js integrations/runners
docker build --no-cache -f integrations/runners/python.Dockerfile -t mp-pytest integrations/runners
docker build --no-cache -f integrations/runners/php.Dockerfile -t mp-phpunit integrations/runners
# Review the images first.
export MP_UNITTEST="$(docker image inspect --format '{{.Id}}' mp-unit)"
id=$(docker image inspect --format '{{.Id}}' mp-pytest)
mergeproof audit feature main --deep --check test_cart.py --runner pytest --image "$id" --repeat 2
```

Repeat accepts 1–3 attempts per snapshot. Different statuses mark the evidence unstable. A consistent failing exit can reflect setup errors. Inspect the test independently. Image IDs and digests identify content and do not establish trust. For the full repository Docker suite, set MERGEPROOF_DOCKER=1 and supply all six local image variables. Set MP_NODE and MP_UNITTEST to the plain image IDs, MP_JEST and MP_VITEST to the JavaScript image ID, MP_PHPUNIT to the PHPUnit image ID and MP_PYTEST to the pytest image ID.

## Repair verification

The [repair command](guide.md#generate-and-run-a-regression) adds a fifth snapshot for the simulated patch. It overlays an identical generated test on each tree and requires two or three matching attempts. A test file or result marker collision prevents verification. Use a reviewed local Unix socket with no DOCKER_CONTEXT override. Review the full snapshots and the optional application adapter before enabling `--verify`. Model sharing is a separate opt-in.

## Local annotations

`mergeproof pr 42 --deep --annotations warnings.txt` writes escaped GitHub workflow command lines to a fresh file. Inspect it locally before using it in a trusted workflow. The file includes gaps and conflicts. No comment, workflow or check is created automatically. File paths can refer to unchanged consumers.

Use `--draft review.md` for an optional local PR review draft. It includes pinned commit IDs and a bounded summary. Review the content, internal paths, record keys and identifiers before sharing. MergeProof never posts it to GitHub automatically.

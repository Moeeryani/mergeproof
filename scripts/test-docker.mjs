// Run just the container portion of the local release matrix. Never pull.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const env = { ...process.env, MERGEPROOF_DOCKER: "1" };
const docker = (...args) =>
  execFileSync("docker", args, {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 15000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

function checkEngine() {
  if (env.DOCKER_CONTEXT) throw Error("Unset DOCKER_CONTEXT for local tests");
  env.DOCKER_HOST ||= docker(
    "context",
    "inspect",
    "--format",
    "{{.Endpoints.docker.Host}}",
  );
  if (!env.DOCKER_HOST.startsWith("unix:///"))
    throw Error("Expected a local Unix Docker socket");
  const server = docker("info", "--format", "{{.ServerVersion}}");
  console.log("Docker", server, "Node", process.version);
  const images = new Set();
  for (const name of ["javascript", "python"]) {
    const recipe = new URL(
      "../integrations/runners/" + name + ".Dockerfile",
      import.meta.url,
    );
    const from = readFileSync(recipe, "utf8").split(/\r?\n/)[0];
    if (!/^FROM [\w./:-]+@sha256:[a-f0-9]{64}$/.test(from))
      throw Error("Expected a digest-pinned base for " + name);
    images.add(from.slice(5));
  }
  // Both plain runners must exercise their pinned defaults.
  delete env.MP_NODE;
  delete env.MP_UNITTEST;
  for (const key of ["MP_JEST", "MP_VITEST", "MP_PYTEST", "MP_PHPUNIT"]) {
    if (!/^sha256:[a-f0-9]{64}$/.test(env[key] ?? ""))
      throw Error("Set " + key + " to a reviewed local image ID");
    images.add(env[key]);
  }
  for (const image of images) {
    const id = docker("image", "inspect", "--format", "{{.Id}}", image);
    if (!/^sha256:[a-f0-9]{64}$/.test(id))
      throw Error("Missing local Docker image " + image);
    console.log(image, id);
  }
}

function main() {
  checkEngine();
  const task = spawnSync(
    process.execPath,
    [
      "--test",
      "--test-concurrency=1",
      "--test-reporter=tap",
      "--test-name-pattern=^(optional Docker probe |repeat the same unittest against two reviewed Python images$|application regression across five snapshots in |four snapshots in )",
      "tests/discovery.test.mjs",
      "tests/evidence.test.mjs",
      "tests/repair-runtime.test.mjs",
      "tests/runners.test.mjs",
    ],
    { cwd: root, env, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" },
  );
  if (task.error) throw task.error;
  process.stdout.write(task.stdout);
  if (task.status !== 0 || !/^# pass 13$/m.test(task.stdout))
    throw Error("Docker verification incomplete. Expected 13 passing cases");
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

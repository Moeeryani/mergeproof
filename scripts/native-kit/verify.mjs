// Run only from the verified, freshly extracted kit. Never upload command output.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const { platform, arch, version: node } = process;
if (process.argv.length !== 3 || process.argv[2] !== platform ||
    !["win32", "darwin", "linux"].includes(platform)) {
  console.error("Wrong platform. Use the launcher for the native operating system.");
  process.exit(2);
}

const report = { schema: 1, platform, arch, node, status: "failed" };
const file = `verification-${platform}-${arch}-${node}-${randomUUID()}.json`;
const windows = platform === "win32";
function run(command, args) {
  return execFileSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      npm_config_offline: "true",
      npm_config_update_notifier: "false",
      npm_config_ignore_scripts: "true",
    },
  }).trim();
}
function version(text, major, minor) {
  assert.match(text, /^\d+\.\d+\.\d+$/);
  const [a, b] = text.split(".").map(Number);
  assert(a > major || (a === major && b >= minor));
  return text;
}
let phase;
try {
  phase = "integrity";
  const pins = JSON.parse(readFileSync("pins.json", "utf8"));
  for (const key of ["candidate", "previous"]) {
    const path = key + ".tgz";
    assert(lstatSync(path).isFile());
    const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
    assert.equal(hash, pins[key].sha256);
    report[key] = hash;
  }

  phase = "node";
  version(node.slice(1), 20, 0);
  phase = "git";
  const git = run("git", ["--version"]);
  report.git = version(/^git version (\d+\.\d+\.\d+)\b/.exec(git)?.[1], 2, 38);
  phase = "python-sqlite";
  report.python = version(run(windows ? "python" : "python3", [
    "-I", "-S", "-c",
    "import platform, sqlite3; print(platform.python_version())",
  ]), 3, 10);

  phase = "install-and-upgrade";
  // cmd.exe is needed for npm.cmd. All arguments are fixed, including filenames.
  const args = ["--silent", "--offline", "--ignore-scripts", "run", "check:native",
    "--", "candidate.tgz", "previous.tgz"];
  const output = windows
    ? run("cmd.exe", ["/d", "/c", "npm.cmd", ...args])
    : run("npm", args);
  phase = "result";
  const result = JSON.parse(output);
  assert.deepEqual(result.checks, ["global", "clean", "upgrade"]);
  assert.equal(result.from, pins.previous.version);
  assert.equal(result.version, pins.candidate.version);
  assert.equal(result.git, git);
  for (const field of ["platform", "arch", "node", "candidate", "previous"])
    assert.equal(result[field], report[field]);
  report.npm = version(result.npm, 0, 0);
  report.checks = result.checks;
  report.status = "passed";
} catch (error) {
  report.failedAt = phase;
  process.exitCode = 1;
  console.error(`Verification failed at ${phase}. Keep the following diagnostics private.`);
  console.error(error.message);
}
writeFileSync(file, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
console.log(`Install verification ${report.status}. Review ${file} before sharing.`);

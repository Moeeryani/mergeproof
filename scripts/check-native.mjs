// Run with npm run check:native -- <candidate.tgz> [previous.tgz].
// Only install previously reviewed local packages. Nothing is sent to a registry.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";

const [candidate, previous, ...extra] = process.argv.slice(2);
const npm = process.env.npm_execpath;
if (!npm || !candidate || extra.length)
  throw Error("Use npm run check:native -- candidate.tgz [previous.tgz]");
const expected = JSON.parse(readFileSync("package.json", "utf8"));
const windows = process.platform === "win32";
function digest(file) {
  if (!file.endsWith(".tgz") || !statSync(file).isFile())
    throw Error("Expected a local .tgz file");
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
const report = {
  platform: process.platform,
  arch: process.arch,
  node: process.version,
  git: execFileSync("git", ["--version"], { encoding: "utf8" }).trim(),
  candidate: digest(candidate),
  version: expected.version,
  previous: previous ? digest(previous) : null,
  checks: [],
};
const root = mkdtempSync(join(tmpdir(), "MergeProof validation "));
try {
  const globalDir = join(root, "global install");
  const bin = (dir) =>
    dir === globalDir
      ? windows
        ? dir
        : join(dir, "bin")
      : join(dir, "node_modules", ".bin");
  const env = {
    ...process.env,
    npm_config_offline: "true",
    npm_config_audit: "false",
    npm_config_fund: "false",
    npm_config_update_notifier: "false",
  };
  function invoke(command, args, dir = root, extraEnv = {}) {
    return execFileSync(command, args, {
      cwd: dir,
      env: { ...env, ...extraEnv },
      encoding: "utf8",
      timeout: 120000,
    }).trim();
  }
  report.npm = invoke(process.execPath, [npm, "--version"]);
  function install(file, dir) {
    mkdirSync(dir, { recursive: true });
    invoke(process.execPath, [
      npm,
      "install",
      "--prefix",
      dir,
      "--ignore-scripts",
      "--offline",
      "--no-audit",
      "--no-fund",
      ...(dir === globalDir ? ["--global"] : []),
      resolve(file),
    ]);
    const manifest = join(
      dir,
      ...(windows || dir !== globalDir ? [] : ["lib"]),
      "node_modules",
      expected.name,
      "package.json",
    );
    const pkg = JSON.parse(readFileSync(manifest, "utf8"));
    assert.equal(pkg.name, expected.name);
    if (file === candidate) {
      for (const path of [
        "integrations/runners/javascript.Dockerfile",
        "integrations/runners/javascript/package.json",
        "integrations/runners/javascript/npm-shrinkwrap.json",
        "integrations/runners/python.Dockerfile",
        "integrations/runners/python-requirements.txt",
        "integrations/runners/php.Dockerfile",
        "docs/handbook.md",
        "docs/handbook.ar.md",
        "docs/beta.md",
        "examples/playground/index.html",
      ]) {
        assert(
          readFileSync(join(dirname(manifest), path)).equals(
            readFileSync(path),
          ),
          "Installed file differs from checkout: " + path,
        );
      }
    }
    // Exercise npm's actual shim. No user input is interpolated into the Windows command.
    const version = windows
      ? invoke("cmd.exe", ["/d", "/c", "mergeproof.cmd --version"], bin(dir))
      : invoke(join(bin(dir), "mergeproof"), ["--version"]);
    assert.equal(version, pkg.version);
    return version;
  }
  assert.equal(install(candidate, globalDir), expected.version);
  report.checks.push("global");
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH");
  for (const mode of previous ? ["clean", "upgrade"] : ["clean"]) {
    const dir = join(root, mode + " install");
    if (mode === "upgrade") {
      report.from = install(previous, dir);
      assert.notEqual(
        report.from,
        expected.version,
        "The upgrade needs a different installed version",
      );
    }
    assert.equal(install(candidate, dir), expected.version);
    const cli = join(
      dir,
      "node_modules",
      expected.name,
      "skills/mergeproof/scripts/cli.mjs",
    );
    invoke(process.execPath, [cli, "demo", "--html", join(dir, "demo.html")]);
    invoke(
      process.execPath,
      ["scripts/check-install.mjs", dir],
      process.cwd(),
      { [pathKey]: bin(globalDir) + delimiter + env[pathKey] },
    );
    report.checks.push(mode);
  }
} finally {
  removeTemp(root);
}
console.log(JSON.stringify(report, null, 2));

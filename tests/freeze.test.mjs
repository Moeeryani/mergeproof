import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { frozen, surface } from "../scripts/rc-surface.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) =>
  readFileSync(new URL("../" + name, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));
const runners = "integrations/runners/";

test("beta.3 package, exports, CLI, JSON and MCP contract remains stable", async () => {
  assert.deepEqual(await surface(root), frozen);
});

test("editor commands and trust requirements remain stable", () => {
  const editor = JSON.parse(read("integrations/vscode/package.json"));
  assert.equal(editor.version, pkg.version);
  assert.equal(editor.private, true);
  assert.equal(editor.capabilities.untrustedWorkspaces.supported, false);
  assert.equal(editor.capabilities.virtualWorkspaces.supported, false);
  assert.deepEqual(
    editor.contributes.commands.map((c) => c.command),
    ["mergeproof.review", "mergeproof.evidence", "mergeproof.clear"],
  );
});

test("the CLI, cache namespace and bundled reports use the package version", () => {
  for (const file of [
    "skills/mergeproof/scripts/report.mjs",
    "skills/mergeproof/scripts/parallel.mjs",
    "skills/mergeproof/scripts/scan-cache.mjs",
    "docs/guide.md",
    "docs/handbook.md",
    "docs/handbook.ar.md",
    "examples/playground/index.html",
  ]) {
    assert(read(file).includes(pkg.version), file);
  }
});

test("bundled parser hashes and license notices match the reviewed inventory", () => {
  execFileSync(process.execPath, ["scripts/check-vendor.mjs"], { cwd: root });
});

test("runner builds pin bases, enforce security floors and verify downloads", () => {
  const runtime = read("skills/mergeproof/scripts/runtime.mjs");
  const guide = read("docs/runtime.md");
  for (const name of ["javascript", "php", "python"]) {
    const recipe = read(runners + name + ".Dockerfile");
    const from = recipe.split("\n")[0];
    assert.match(from, /^FROM [\w./:-]+@sha256:[a-f0-9]{64}(?: AS plain)?$/);
    assert.match(recipe, /^RUN apk --no-cache upgrade/m);
    assert.match(recipe, /apk --no-cache add 'busybox>=1\.38\.0-r13'/);
    if (name !== "php") {
      assert.match(from, / AS plain$/);
      assert.match(recipe, /^FROM plain$/m);
      assert(!runtime.includes(from.split(" ")[1]));
      assert(guide.includes("--target plain -f " + runners + name + ".Dockerfile"));
    }
    if (name !== "javascript") {
      assert.match(recipe, /'sqlite-libs>=3\.54\.1-r1'/);
      assert(recipe.includes("'krb5-libs>=1.22.5-r0'"));
      assert.match(recipe, /--only-binary=:all: --require-hashes/);
    }
  }
  const php = read(runners + "php.Dockerfile");
  assert.equal(php.split("\n")[0], read(runners + "python.Dockerfile").split(" AS ")[0]);
  const download = php.split("\n").find((line) => line.startsWith("ADD "));
  assert.match(
    download,
    /^ADD --checksum=sha256:[a-f0-9]{64} --chmod=0644 https:\/\/phar\.phpunit\.de\/phpunit-\d+\.\d+\.\d+\.phar \/opt\/mergeproof\/phpunit\.phar$/,
  );
  assert(php.includes('exec php /opt/mergeproof/phpunit.phar --do-not-record-test-run-history "$@"'));
  assert(php.endsWith("&& /opt/mergeproof/phpunit --version\n"));
  const rows = read(runners + "python-requirements.txt")
    .trim()
    .split("\n");
  for (const row of rows)
    assert.match(row, /^[\w.-]+==[\d.]+ --hash=sha256:[0-9a-f]{64}$/);
  assert.equal(
    new Set(rows.map((r) => r.split("==")[0].toLowerCase())).size,
    rows.length,
  );
  assert(rows.some((r) => r.startsWith("pytest==")));
  assert.match(
    read(runners + "python.Dockerfile"),
    /--only-binary=:all: --require-hashes/,
  );
});

test("the optional JS image installs the reviewed tree with no lifecycle scripts", () => {
  const recipe = read(runners + "javascript.Dockerfile");
  assert.match(recipe, /^RUN npm ci --ignore-scripts /m);
  const config = JSON.parse(read(runners + "javascript/package.json"));
  const { packages } = JSON.parse(
    read(runners + "javascript/npm-shrinkwrap.json"),
  );
  assert.equal(config.private, true);
  assert.deepEqual(packages[""].dependencies, config.dependencies);
  for (const [name, version] of Object.entries(config.dependencies)) {
    assert.equal(packages["node_modules/" + name].version, version);
  }
  for (const [path, item] of Object.entries(packages)) {
    if (!path) continue;
    assert.match(item.resolved, /^https:\/\/registry\.npmjs\.org\//);
    assert.match(item.integrity, /^sha512-[\w+/]{86}==$/);
    assert(item.license);
    for (const [name, version] of Object.entries(config.overrides)) {
      if (path.endsWith("node_modules/" + name))
        assert.equal(item.version, version);
    }
  }
});

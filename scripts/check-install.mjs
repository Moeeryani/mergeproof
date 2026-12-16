// Run after installing the exact tarball locally and globally in temporary prefixes.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo, scenario, domains } from "../benchmark/fixtures.mjs";
import { review, launcher } from "../integrations/vscode/extension.cjs";

const prefix = resolve(process.argv[2]);
const local = createRequire(join(prefix, "probe.cjs"));
const name = "@moeeryani/mergeproof";
const scripts = name + "/skills/mergeproof/scripts/";
const cli = local.resolve(scripts + "cli.mjs");
const version = JSON.parse(readFileSync("package.json")).version;
assert.equal(local(name + "/package.json").version, version);
const api = await import(pathToFileURL(local.resolve(name)));
assert.equal(api, await import(pathToFileURL(local.resolve(scripts + "audit.mjs"))));

const f = scenario(domains[0], 0);
const conflict = repo();
try {
  const report = api.audit("feature", "main", { cwd: f.cwd });
  assert.equal(report.verdict, "BLOCK");
  assert.equal(report.version, version);
  assert.equal(report.decision, undefined);
  const signal = api.evaluate(report).decision.signals[0];
  assert.equal(signal.evidence, "E3");
  assert.equal(signal.attribution, "merge-induced");
  const strict = spawnSync(process.execPath,
    [cli, "demo", "--evidence", "--block-on-review", "--counterexamples", "--json"],
    { cwd: f.cwd, encoding: "utf8" });
  assert.equal(strict.status, 1, strict.stderr);
  const demo = JSON.parse(strict.stdout);
  assert.equal(demo.verdict, "BLOCK");
  assert.equal(demo.properties[0].witness, 106);
  assert.equal(demo.properties[0].accepted[1], 102);
  const graph = spawnSync(process.execPath, [cli, "graph", "feature", "main", "--json"],
    { cwd: f.cwd, encoding: "utf8" });
  assert.equal(graph.status, 1, graph.stderr);
  assert.ok(JSON.parse(graph.stdout).impact);
  const stack = spawnSync(process.execPath, [cli, "stack", "feature", "--target", "main", "--json"],
    { cwd: f.cwd, encoding: "utf8" });
  assert.equal(stack.status, 1, stack.stderr);
  assert.equal(JSON.parse(stack.stdout).requested.tree, report.tree);
  assert.equal(api.stack(["feature"], { cwd: f.cwd, target: "main" }).verdict, "BLOCK");
  const repair = spawnSync(process.execPath, [cli, "repair", "feature", "main", "--json"],
    { cwd: f.cwd, encoding: "utf8" });
  assert.equal(repair.status, 0, repair.stderr);
  const preview = JSON.parse(repair.stdout);
  assert.equal(preview.status, "preview");
  assert.equal(preview.runtime, undefined);
  assert.equal(preview.edit.replacement, 106);
  assert.equal(preview.patch, (await api.repair("feature", "main", { cwd: f.cwd })).patch);
  const scan = spawnSync(process.execPath, [cli, "scan", "feature", "main", "--json"],
    { cwd: f.cwd, encoding: "utf8" });
  assert.equal(scan.status, 1, scan.stderr);
  const scanned = JSON.parse(scan.stdout);
  assert.equal(scanned.tree, report.tree);
  assert.equal(scanned.performance.cache.state, "disabled");
  assert.equal((await api.scan("feature", "main", { cwd: f.cwd })).verdict, "BLOCK");
  const modeled = api.audit("feature", "main", { cwd: f.cwd, counterexamples: true });
  assert.equal(modeled.properties[0].witness, 106);
  assert.equal(demo.overview.schemaVersion, 1);
  assert.equal(demo.overview.verdict, "BLOCK");
  const setup = spawnSync(process.execPath, [cli, "setup", "--brief"], {
    cwd: f.cwd, encoding: "utf8", input: "feature\nmain\nstandard\n",
  });
  assert.equal(setup.status, 1, setup.stderr);
  assert.match(setup.stdout, /BLOCK.*\n.*1 error\b/);
  assert.equal(demo.decision.legacyVerdict, "REVIEW");
  assert.equal(demo.decision.signals[0].severity, "warning");
  assert.ok(readFileSync(join(prefix, "demo.html"), "utf8").includes(`MergeProof / ${version}<`));
  const server = spawnSync(process.execPath, [local.resolve(scripts + "mcp.mjs")], {
    cwd: f.cwd,
    encoding: "utf8",
    input: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    }) + "\n",
  });
  assert.equal(server.status, 0, server.stderr);
  assert.equal(JSON.parse(server.stdout).result.serverInfo.version, version);
  conflict.branches({ "a b": "1" }, { "a b": "2" }, { "a b": "3" });
  for (const [source, expected] of [["feature", 2], ["missing-ref", 3]]) {
    const task = spawnSync(process.execPath, [cli, "audit", source, "main"], {
      cwd: conflict.cwd, encoding: "utf8",
    });
    assert.equal(task.status, expected, task.stderr);
  }
  f.git("switch", "feature");
  const workspace = {
    isTrusted: true,
    workspaceFolders: [{ uri: { scheme: "file", fsPath: f.cwd } }],
  };
  const command = launcher();
  if (process.platform === "win32") assert.equal(command.length, 2);
  const result = await review({ workspace }, { show() {}, replace() {} });
  assert.equal(result.status, 1, result.text);
  assert.match(result.text, /BLOCK/);
} finally {
  f.close();
  conflict.close();
}

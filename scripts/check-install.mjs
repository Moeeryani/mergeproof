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
  assert.equal(api.audit("feature", "main", { cwd: f.cwd }).verdict, "BLOCK");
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

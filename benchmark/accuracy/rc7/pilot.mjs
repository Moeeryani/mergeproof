// Select on topology only. Never check out code or produce predictions here.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1", GIT_NO_LAZY_FETCH: "1",
  GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null" };
for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY"]) delete env[name];
const git = (cwd, ...args) => execFileSync("git", args,
  { cwd, env, encoding: "utf8", maxBuffer: 32e6, stdio: ["ignore", "pipe", "pipe"] }).trim();
const here = fileURLToPath(new URL("../../../", import.meta.url));
const previous = git(here, "grep", "-hoE", "[0-9a-f]{40}", "b6dc951", "--", "benchmark");
const seen = new Set(previous.split("\n"));
assert.equal(seen.size, 63540);
const roots = process.argv.slice(2);
assert.equal(roots.length, 2, "Supply bare Eve and Laravel Query Builder histories");
const pins = [...readFileSync(new URL("./PLAN.md", import.meta.url), "utf8")
  .matchAll(/github\.com\/([\w.-]+\/[\w.-]+)\/tree\/([0-9a-f]{40})/g)];
assert.equal(pins.length, 2);
const rows = [];
for (const [i, [, project, tip]] of pins.entries()) {
  const at = (...args) => git(roots[i], ...args);
  assert.equal(at("rev-parse", "--is-bare-repository"), "true");
  assert.equal(at("rev-parse", "--is-shallow-repository"), "false");
  const ids = at("rev-list", tip).split("\n");
  assert.equal(ids.length, [3454, 1089][i]);
  for (const id of ids) {
    assert(!seen.has(id), "Overlapping commit " + id);
    seen.add(id);
  }
  const selected = at("rev-list", "--first-parent", "--min-parents=2", "--max-parents=2",
    "--max-count=20", tip).split("\n").filter(Boolean);
  for (const merge of selected) {
    const [target, source] = at("show", "-s", "--format=%P", merge).split(" ");
    assert(seen.has(target) && seen.has(source));
    const actual = at("rev-parse", merge + "^{tree}");
    const id = createHash("sha256").update(project + "/" + merge).digest("hex").slice(0, 16);
    rows.push({ id, project, tip, merge, target, source, actual });
  }
}
assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
console.log(rows.map((row) => JSON.stringify(row)).join("\n"));

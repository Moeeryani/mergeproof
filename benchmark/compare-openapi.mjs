// Optional comparison. Install oasdiff separately. Only synthetic inputs are read.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "./fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";

const spec = {
  openapi: "3.0.3",
  info: { title: "Checkout", version: "1.0.0" },
  paths: { "/pay": { post: { responses: { 200: { description: "Paid" } } } } },
};
for (const remove of [true, false]) {
  const f = repo();
  try {
    const revision = remove
      ? { ...spec, paths: {} }
      : { ...spec, info: { ...spec.info, description: "Payments" } };
    f.branches(
      { "openapi.json": spec },
      { "notes.txt": "review checkout" },
      { "openapi.json": revision },
    );
    const result = audit("feature", "main", { cwd: f.cwd, deep: true });
    f.git("merge", "--no-edit", "feature");
    assert.equal(result.tree, f.git("rev-parse", "HEAD^{tree}"));
    writeFileSync(join(f.cwd, "before.json"), f.git("show", "HEAD^1:openapi.json"));
    const run = spawnSync(
      "oasdiff",
      ["breaking", "before.json", "openapi.json", "--fail-on", "ERR", "-f", "json"],
      { cwd: f.cwd, encoding: "utf8" },
    );
    if (run.error) throw run.error;
    assert.equal(run.status, remove ? 1 : 0, run.stderr);
    const changes = JSON.parse(run.stdout);
    const rules = result.findings.map((finding) => finding.rule);
    assert.equal(result.verdict, remove ? "BLOCK" : "REVIEW");
    assert.deepEqual(rules, remove ? ["route-removed"] : []);
    assert.deepEqual(
      changes.map(({ id, operation, path }) => [id, operation, path]),
      remove ? [["api-path-removed-without-deprecation", "POST", "/pay"]] : [],
    );
    console.log(remove ? "Removal" : "Description", result.verdict, rules, changes);
  } finally {
    f.close();
  }
}

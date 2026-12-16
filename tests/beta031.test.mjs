import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { repo } from "../benchmark/fixtures.mjs";

function compare(t, base, source) {
  const f = repo();
  t.after(f.close);
  f.branches(base, {}, source);
  return audit("feature", "main", { cwd: f.cwd });
}

test("Git hunk and Node resolution controls match independent outcomes", () => {
  const path = fileURLToPath(new URL("../benchmark/review/probes.mjs", import.meta.url));
  const { stats } = JSON.parse(execFileSync(process.execPath, [path], { encoding: "utf8" }));
  assert.deepEqual(stats["committed-conflict"], { TP: 72, TN: 120, FP: 0, FN: 0 });
  assert.deepEqual(stats["package-contract"], { TP: 8, TN: 4, FP: 0, FN: 0 });
});

test("an invalid marker prefix cannot steal the line from a later diff3 hunk", t => {
  const file = "app.swift";
  const text = [
    "<<<<<<< left", ">>>>>>> right", "=======", "<<<<<<<<< left", "left()",
    "||||||||| base", "base()", "=========", "right()", ">>>>>>>>> right",
  ].join("\r\n");
  const result = compare(t, {}, { [file]: text });
  assert.equal(result.verdict, "BLOCK");
  assert.equal(result.findings.find(f => f.rule === "committed-conflict").line, 4);
});

test("reordering package subpaths leaves exports unchanged", t => {
  const exports = { "./a": "./a.js", "./b": "./b.js" };
  const result = compare(t, { "package.json": { exports } },
    { "package.json": { exports: Object.fromEntries(Object.entries(exports).reverse()) } });
  assert.ok(!result.findings.some(f => f.rule === "package-contract"));
});

test("non-object npm manifests are unscored rather than a removed entry point", t => {
  const result = compare(t, { "package.json": { main: "./a.js" } }, { "package.json": [] });
  assert.equal(result.verdict, "INCOMPLETE");
  assert.ok(!result.findings.some(f => f.rule === "package-contract"));
});

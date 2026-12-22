import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("effective precision rejects an incomplete replay and counts every unresolved decision once", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mp-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "rows.jsonl");
  const script = fileURLToPath(new URL("./gate.mjs", import.meta.url));
  const original = readFileSync(new URL("../rc4/candidate.jsonl", import.meta.url), "utf8")
    .trim().split("\n").map(JSON.parse);
  function run(change, status) {
    const rows = structuredClone(original);
    change(rows);
    writeFileSync(file, rows.map((r) => JSON.stringify(r)).join("\n"));
    const result = spawnSync(process.execPath, [script, file, "--require-target"], { encoding: "utf8" });
    assert.equal(result.status, status, result.stderr);
    if (status === 1) return JSON.parse(result.stdout);
  }
  const baseline = run(() => {}, 1);
  assert.equal(baseline.effective.hits, 8);
  assert.equal(baseline.effective.total, 12);
  assert.equal(baseline.meetsTarget, false);
  const miss = run((rows) => Object.assign(rows.find((r) => r.observed),
    { observed: false, complete: false, verdict: "INCOMPLETE" }), 1);
  assert.equal(miss.effective.total, 12);
  assert.equal(miss.recall.rate, 7 / 8);
  const both = run((rows) => Object.assign(rows.find((r) => r.observed),
    { complete: false, verdict: "INCOMPLETE" }), 1);
  assert.equal(both.effective.total, 12);
  for (const mutate of [
    (rows) => rows.pop(),
    (rows) => { rows[1] = rows[0]; },
    (rows) => { rows[0].expected = true; },
    (rows) => { rows[0].tree = "f".repeat(40); },
    (rows) => { rows.find((r) => !r.complete).comparison = null; },
    (rows) => Object.assign(rows.find((r) => !r.complete), { verdict: "PASS", complete: true }),
    (rows) => { rows[0].block = true; },
  ]) run(mutate, 2);
});

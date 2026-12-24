import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Diagnostic only. Never modify replay output or pass labels to the detector.
test("frozen mismatch obligations bound the official score even with perfect recall", (t) => {
  const rows = readFileSync(new URL("../rc4/candidate.jsonl", import.meta.url), "utf8")
    .trim().split("\n").map(JSON.parse);
  const json = rows.filter(r => r.rule === "inferred-lte");
  const mandatory = json.filter(r => r.comparison === "mismatch");
  const ambiguous = mandatory.filter(r => !r.expected);
  const positives = json.filter(r => r.expected);
  assert.deepEqual([json.length, mandatory.length, positives.length, ambiguous.length], [32, 12, 8, 4]);
  assert.ok(positives.every(r => mandatory.includes(r)));
  const dir = mkdtempSync(join(tmpdir(), "mp-bound-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "synthetic.jsonl");
  function gate(status, reason) {
    writeFileSync(file, rows.map(r => JSON.stringify(r)).join("\n"));
    const result = spawnSync(process.execPath, [
      fileURLToPath(new URL("../rc6/gate.mjs", import.meta.url)), file, "--require-target",
    ], { encoding: "utf8" });
    assert.equal(result.status, status, result.stderr);
    if (reason) return assert.match(result.stderr, reason);
    const score = JSON.parse(result.stdout);
    assert.equal(score.recall.rate, 1);
    assert.equal(score.effective.hits, positives.length);
    assert.equal(score.effective.total, mandatory.length);
    assert.equal(score.meetsTarget, false);
  }
  // Best case for every other row. Each disputed mismatch has three legal states.
  for (const r of json)
    Object.assign(r, { complete: true, observed: r.expected, verdict: r.expected ? "REVIEW" : "PASS" });
  for (let n = 0; n < 3 ** ambiguous.length; n++) {
    ambiguous.forEach((r, i) => {
      const state = Math.floor(n / 3 ** i) % 3;
      Object.assign(r, { complete: state === 2, observed: state !== 0,
        verdict: state === 2 ? "REVIEW" : "INCOMPLETE" });
    });
    gate(1);
  }
  for (const r of ambiguous) {
    Object.assign(r, { complete: true, observed: false, verdict: "PASS" });
    gate(2, /Silent mismatch/);
    r.comparison = null;
    gate(2, /Changed comparison/);
    Object.assign(r, { comparison: "mismatch", observed: true, verdict: "REVIEW" });
  }
  t.diagnostic(JSON.stringify({ maximum: positives.length / mandatory.length,
    needed: Math.ceil(0.85 * mandatory.length), possible: positives.length }));
});

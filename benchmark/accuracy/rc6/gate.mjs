// Apply the original workload denominator to a fresh comprehensive replay.
// Only JSON rows enter the score. Keep the JS controls as a regression check.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { interval } from "../../mergeproof-bench/score.mjs";

const read = (file) => readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const frozen = read(new URL("../rc4/candidate.jsonl", import.meta.url));
function score(rows) {
  assert.equal(rows.length, 44, "Require the full replay");
  assert.equal(new Set(rows.map((r) => r.tree)).size, 44, "Repeated tree");
  for (const [i, row] of rows.entries()) {
    const original = frozen[i];
    for (const key of ["tree", "domain", "layout", "relation", "offset", "expected", "rule", "comparison"])
      assert.equal(row[key], original[key], "Changed " + key + " at row " + (i + 1));
    if (original.domain === "js") {
      assert.deepEqual(row, original);
      continue;
    }
    assert.equal(typeof row.complete, "boolean");
    assert.equal(typeof row.observed, "boolean");
    assert.equal(row.block, false, "Unexpected block");
    assert.equal(row.verdict, !row.complete ? "INCOMPLETE" : row.observed ? "REVIEW" : "PASS");
    if (row.observed) assert.equal(row.comparison, "mismatch");
    if (row.comparison === "mismatch") assert(row.observed || !row.complete, "Silent mismatch");
  }
  const json = rows.filter((r) => r.rule === "inferred-lte");
  assert.equal(json.length, 32);
  const attention = json.filter((r) => r.observed || !r.complete);
  const correct = json.filter((r) => r.expected && r.observed).length;
  const effective = interval(correct, attention.length);
  const recall = interval(correct, json.filter((r) => r.expected).length);
  return {
    trees: json.length, effective, recall,
    incomplete: json.filter((r) => !r.complete).map((r) => r.tree),
    meetsTarget: (effective?.rate ?? 0) >= 0.85 && recall.rate === 1,
  };
}

const [path, flag, ...extra] = process.argv.slice(2);
try {
  assert(path && (!flag || flag === "--require-target") && !extra.length,
    "Supply the 44-row replay and optionally --require-target");
  const result = score(read(path));
  console.log(JSON.stringify(result, null, 2));
  if (flag && !result.meetsTarget) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}

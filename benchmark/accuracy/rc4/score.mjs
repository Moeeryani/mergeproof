// Compare all frozen labels and trees. No failed decision can leave the
// recall denominator, and an incomplete negative is not a verified pass.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases } from "../cases.mjs";
import { tally, interval } from "../../mergeproof-bench/score.mjs";

const read = (file) => readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const [prior, current] = process.argv.slice(2).map(read);
const labels = [...cases()];
assert.equal(labels.length, 44);
for (const rows of [prior, current]) {
  assert.equal(rows.length, labels.length);
  assert.equal(new Set(rows.map((x) => x.tree)).size, rows.length);
  for (const [i, row] of rows.entries()) {
    const { endpoints, base, edits, ...label } = labels[i];
    for (const [field, value] of Object.entries(label)) assert.equal(row[field], value);
    assert.equal(row.rule, endpoints ? "inferred-lte" : "source-constraint");
    assert.equal(row.tree, prior[i].tree);
    assert.equal(row.comparison, prior[i].comparison);
    assert.equal(row.block, false);
    if (row.rule === "inferred-lte" && row.comparison === "mismatch") {
      assert(row.observed || !row.complete, "An unresolved mismatch cannot silently pass");
    }
    assert.equal(row.verdict, !row.complete ? "INCOMPLETE" : row.observed ? "REVIEW" : "PASS");
  }
}
const limits = (rows) => rows.filter((r) => r.rule === "inferred-lte");
const before = limits(prior), after = limits(current);
assert.equal(after.length, 32);
const baseline = tally(before);
const result = tally(after);
assert.deepEqual([baseline.tp, baseline.fp, baseline.fn, baseline.incomplete], [8, 4, 0, 0]);
assert(result.precision.rate >= 0.85 && result.recall.rate >= 0.90);
assert(result.falseBlocks.rate === 0);
const incomplete = after.filter((r) => !r.complete);
for (const row of incomplete) {
  assert.equal(row.comparison, "mismatch");
  assert.equal(row.verdict, "INCOMPLETE");
  assert(before.find((r) => r.tree === row.tree).observed);
}
const guards = current.filter((r) => r.domain === "js");
assert.equal(guards.length, 12);
assert.deepEqual(guards, prior.filter((r) => r.domain === "js"));
const attention = after.filter((r) => r.observed || !r.complete);
console.log(JSON.stringify({
  baseline, result,
  completed: after.length - incomplete.length,
  negativePasses: after.filter((r) => !r.expected && r.verdict === "PASS").length,
  missingComparisons: after.filter((r) => r.comparison === null).length,
  attentionPrecision: interval(attention.filter((r) => r.expected).length, attention.length),
  unresolved: incomplete.map((r) => r.tree),
}, null, 2));

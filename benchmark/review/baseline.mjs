import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");
const lines = file => read(file).trim().split("\n").map(JSON.parse);
const pins = JSON.parse(read("../bench/merges.json"));
const data = lines("v0.3.0.jsonl");
const evidence = lines("findings.jsonl");
const mirrors = JSON.parse(read("mirrors.json"));
const details = new Map(evidence.map(row => [row.actual, row]));
assert.equal(details.size, evidence.length);
assert.deepEqual(data.map(d => d.project), pins.map(p => p.project));

const seen = new Set();
const totals = {
  projects: data.length, attempts: 0, unsupported: 0, BLOCK: 0, INCOMPLETE: 0,
  REVIEW: 0, reviewRowsWithoutFindings: 0, reviewRowsWithFindings: 0,
  reviewFindings: 0, rules: {}, reviewBySimulation: {},
};
const predictions = [];
for (const [i, { project, rows }] of data.entries()) {
  assert.deepEqual(rows.map(r => r[0]), pins[i].merges.map(m => m[0]));
  for (const [id, verdict, conflicts, gaps, skipped, rules, delta] of rows) {
    assert(!seen.has(id), id);
    seen.add(id);
    totals.attempts++;
    if (verdict === "error") {
      assert.match(conflicts, /Expected one merge base/);
      totals.unsupported++;
      continue;
    }
    assert(["REVIEW", "BLOCK", "INCOMPLETE"].includes(verdict));
    totals[verdict]++;
    const detail = details.get(id);
    if (rules.length) {
      assert.equal(detail.project, project);
      assert.equal(detail.v, verdict);
      assert.deepEqual(detail.findings.map(f => f.rule), rules);
      details.delete(id);
    }
    if (verdict !== "REVIEW") continue;
    assert.equal(gaps, 0);
    const kind = conflicts ? "conflict" : delta ? "changedResolution" : "matchingTree";
    const group = totals.reviewBySimulation[kind] ??= { empty: 0, flagged: 0 };
    group[rules.length ? "flagged" : "empty"]++;
    totals[rules.length ? "reviewRowsWithFindings" : "reviewRowsWithoutFindings"]++;
    for (const rule of rules) {
      totals.reviewFindings++;
      totals.rules[rule] = (totals.rules[rule] ?? 0) + 1;
    }
    for (const f of detail?.findings ?? []) {
      if (f.rule !== "inferred-equal") continue;
      const field = f.message.match(/ · \/(\w+) equal /)[1];
      const key = f.message.endsWith("npm lock metadata") ? "metadata/" + field : field;
      predictions.push([project, id, f.file, key, f.states.candidate].join("|"));
    }
  }
}
assert.equal(details.size, 0);
assert.equal(totals.REVIEW, mirrors.counts.reviews);
const observed = mirrors.events.map(e => {
  assert.equal(e.target, "equal");
  assert.equal(e.source, e.candidate);
  assert(["different", "retired"].includes(e.candidate));
  const state = e.candidate === "different" ? "mismatch" : "missing";
  return [e.project, e.actual, e.file, e.field, state].join("|");
});
assert.deepEqual(predictions.sort(), observed.sort());
totals.npmMirrorChecks = mirrors.counts;
console.log(JSON.stringify(totals, null, 2));

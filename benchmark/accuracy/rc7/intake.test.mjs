import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { assess } from "./intake.mjs";

const candidate = JSON.parse(readFileSync(new URL("../../../scripts/native-kit/rc7/pins.json", import.meta.url))).candidate.sha256;
const sample = Array.from({ length: 7 }, (_, i) => ({ id: "fixture-" + i }));
const labels = sample.map(({ id }, i) => ({
  id, tree: i === 6 ? null : "a".repeat(40), detector: "example",
  label: i < 3 ? "regression" : i < 6 ? "safe" : "unknown",
  basis: "private-card", repair: !i ? "b".repeat(40) : null,
}));
const outcomes = labels.map(({ id, tree, detector }, i) => ({
  id, tree, detector, candidate, signal: ["review", "block", "none", "block", "none", "none", "none"][i],
  complete: [true, false, false, true, false, true, false][i], matches: !i, evidence: "private-report",
}));

test("pilot counts attention once and retains wrong identities, unknowns and abstentions", () => {
  assert.equal(assess(sample, labels).count, 7);
  const { example: r } = assess(sample, labels, outcomes);
  assert.deepEqual([r.tp, r.fp, r.fn, r.incomplete, r.verifiedClear, r.reportedRepairs], [1, 2, 2, 3, 1, 1]);
  assert.equal(r.unscored, 1);
  assert.equal(r.unscoredAttention, 1);
  assert.equal(r.effective.rate, 1 / 5);
  assert.equal(r.blocking.rate, 0);
  assert.equal(r.advisory.rate, 1);
  assert.equal(r.recall.rate, 1 / 3);
  assert.equal(r.falseBlockRate.rate, 1 / 3);
});

test("pilot rejects dropped cases, duplicates and mismatched evidence", () => {
  assert.throws(() => assess(sample, labels.slice(1)));
  assert.throws(() => assess(sample, labels, outcomes.slice(1)));
  assert.throws(() => assess(sample, [...labels.slice(1), labels[0]]));
  for (const patch of [{ id: labels[1].id }, { tree: null }, { detector: "other" },
    { complete: 1 }, { candidate: "other" }, { signal: "none" }, { evidence: "" }]) {
    assert.throws(() => assess(sample, labels, [{ ...outcomes[0], ...patch }, ...outcomes.slice(1)]));
  }
  assert.throws(() => assess(sample, [{ ...labels[0], prediction: "review" }, ...labels.slice(1)]));
  assert.throws(() => assess(sample, labels, outcomes.map((r) => ({ ...r, matches: true }))));
});

test("pilot never grants perfect precision to a detector without observations", () => {
  const result = assess(sample, labels.map((r, i) => i === 6 ? { ...r, detector: "other" } : r),
    outcomes.map((r, i) => i === 6 ? { ...r, detector: "other" } : r));
  assert.equal(result.other.effective, null);
  assert.equal(result.other.recall, null);
  assert.equal(result.other.blocking, null);
  assert.equal(result.other.unscored, 1);
});

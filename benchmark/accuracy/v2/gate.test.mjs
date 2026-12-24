import test from "node:test";
import assert from "node:assert/strict";
import { digest, read } from "./common.mjs";
import { verify } from "./lock.mjs";
import { score } from "./score.mjs";
import { pilot } from "./pilot.mjs";

const pin = "92591a4025fe43720496288172666c0f52a9802939b4b42bdaccbc9a308ab41e";
const cases = verify(pin);
const lines = rows => rows.map(r => JSON.stringify(r)).join("\n");

// Synthetic unit-test predictions only. Never persist these as detector output.
function ideal() {
  return cases.map(({ refs, id, truth, left, right }) => {
    const hit = truth[3].failed;
    const states = { base: "pass", target: "pass", source: "pass", candidate: hit ? "mismatch" : "pass" };
    const rule = "inferred-lte";
    return { id, candidate: digest, reports: [false, true].map(reverse => ({
      ...refs, source: reverse ? refs.target : refs.source, target: reverse ? refs.source : refs.target,
      decision: { coverage: { complete: true },
        signals: hit ? [{ rule, evidence: "E2", attribution: "merge-induced" }] : [] },
      findings: hit ? [{ rule, states, id: "issue" }] : [],
      verdict: hit ? "REVIEW" : "PASS",
      discovery: { suggestions: [{ id: "issue", op: "lte", left: { ...left }, right: { ...right }, states }] },
    })) };
  });
}

test("a perfect detector can clear v2 without matching any historical prediction", () => {
  assert.equal(score(cases, ideal()).meetsTarget, true);
  assert.throws(() => verify("0".repeat(64)));
});

test("incomplete safe rows cost attention and one bad cohort fails the entire gate", () => {
  const rows = ideal();
  for (const r of rows[0].reports) {
    r.decision.coverage.complete = false;
    r.verdict = "INCOMPLETE";
  }
  const result = score(cases, rows);
  assert.equal(result.metrics.inventory.effective.rate, 0.8);
  assert.equal(result.meetsTarget, false);
});

test("missing, repeated, reordered, forged and directionally inconsistent reports fail closed", () => {
  for (const edit of [a => a.pop(), a => a.reverse(), a => a[1] = a[0],
    a => a[0].candidate = "0".repeat(64), a => a[0].reports.pop(),
    a => a[0].reports[1].tree = "bogus", a => a[0].reports[0].verdict = "BLOCK",
    a => a[0].reports[0].discovery.suggestions = [],
    a => a[0].reports[0].discovery.suggestions[0].states.candidate = "mismatch"]) {
    const rows = ideal();
    edit(rows);
    assert.throws(() => score(cases, rows));
  }
});

test("wrong endpoint is a miss and an incomplete signal costs attention only once", () => {
  const rows = ideal();
  for (const r of rows.find(o => o.reports[0].findings.length).reports) {
    r.discovery.suggestions[0].left.pointer = "/wrong";
    r.verdict = "INCOMPLETE";
    r.decision.coverage.complete = false;
  }
  const result = score(cases, rows);
  assert.equal(result.metrics.inventory.attention, 4);
  assert.equal(result.metrics.inventory.recall.rate, 0.75);
  assert.equal(result.meetsTarget, false);
});

test("private pilot binds the candidate, independent labels and evidence before scoring", () => {
  // Mock labels on manifest IDs, never analyze the reserved source trees.
  const labels = read("../rc7/pilot.jsonl").trim().split("\n").map((s, i) => ({
    id: JSON.parse(s).id, tree: (i + 1).toString(16).padStart(40, "0"), detector: "test",
    label: i === 39 ? "unknown" : i < 20 ? "regression" : "safe", basis: "mock", repair: null,
  }));
  const reports = labels.map(({ id, tree, detector }, i) => ({ id, tree, detector,
    candidate: digest, matches: i < 20, complete: true, signal: i < 20 ? "review" : "none", evidence: "mock" }));
  const raw = lines(labels);
  const { labelLock } = pilot(pin, raw);
  const result = pilot(pin, raw, labelLock, lines(reports));
  assert.equal(result.metrics.test.workload.total, 21);
  assert.equal(result.meetsTarget, false);
  assert.throws(() => pilot(pin, raw + "\n", labelLock, lines(reports)));
  reports[0].candidate = "0".repeat(64);
  assert.throws(() => pilot(pin, raw, labelLock, lines(reports)));
});

import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { materialize } from "./replication.mjs";

test("replication preserves scoring code and never reuses a merged tree", async t => {
  const root = mkdtempSync(join(tmpdir(), "mp-replication-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const other = await materialize(join(root, "study"));
  assert.equal(other.length, 56);
  assert.equal(new Set([...cases, ...other].map(c => c.refs.tree)).size, 112);
  for (const f of ["score.mjs", "run.mjs", "lock.mjs"])
    assert.equal(JSON.parse(read("lock.json")).hashes[f], JSON.parse(read("replication/lock.json")).hashes[f]);
});

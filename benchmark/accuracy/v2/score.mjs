import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { interval } from "../../mergeproof-bench/score.mjs";
import { digest } from "./common.mjs";

function inspect(c, r, reverse) {
  const { tree, base, source, target } = c.refs;
  assert.deepEqual([r.tree, r.base, r.source, r.target],
    [tree, base, reverse ? target : source, reverse ? source : target]);
  const complete = r.decision.coverage.complete;
  assert.equal(typeof complete, "boolean");
  const signals = r.decision.signals;
  assert.equal(signals.length, r.findings.length);
  assert(signals.length <= 1 && signals.every(s => !s.suppressed));
  const [s] = signals, [f] = r.findings;
  const pair = p => isDeepStrictEqual(p.left, c.left) && isDeepStrictEqual(p.right, c.right);
  const suggestions = r.discovery.suggestions;
  const matched = suggestions.find(p => pair(p) && p.op === "lte");
  const mismatch = suggestions.some(p => p.states.candidate === "mismatch");
  const caller = r.discovery.paginationConsumer;
  const verified = (caller?.request === c.left.file && caller.provider === c.right.file) ||
    r.discovery.identityChecks?.some(p => pair(p) && p.kind === "distinct-sku");
  const signal = !!s;
  assert.equal(r.verdict, !complete ? "INCOMPLETE" : signal ? "REVIEW" : "PASS");
  if (complete && !signal) {
    assert(!mismatch, "Silent mismatch");
    assert(verified || (matched && !matched.unverified && matched.states.candidate === "pass"),
      "Unexplained clear");
  }
  const correct = !!(signal && matched && f.id === matched.id && f.rule === "inferred-lte" &&
    s.rule === f.rule && s.evidence === "E2" && s.attribution === "merge-induced" &&
    isDeepStrictEqual(f.states, { base: "pass", target: "pass", source: "pass", candidate: "mismatch" }) &&
    isDeepStrictEqual(f.states, matched.states));
  return { complete, signal, correct, mismatch, verdict: r.verdict };
}

export function score(cases, observations) {
  assert.equal(observations.length, cases.length);
  assert.equal(new Set(cases.map(c => c.refs.tree)).size, cases.length);
  const cohorts = new Map();
  for (const [i, c] of cases.entries()) {
    const row = observations[i];
    assert.equal(row.id, c.id);
    assert.equal(row.candidate, digest);
    assert.equal(row.reports.length, 2);
    const first = inspect(c, row.reports[0], false);
    assert.deepEqual(first, inspect(c, row.reports[1], true), "Directional disagreement");
    if (!cohorts.has(c.group)) cohorts.set(c.group, []);
    cohorts.get(c.group).push({ ...first, expected: c.truth[3].failed });
  }
  const metrics = {};
  for (const [name, rows] of cohorts) {
    const count = predicate => rows.filter(predicate).length;
    const attention = count(r => r.signal || !r.complete);
    const hits = count(r => r.correct && r.expected);
    const positives = count(r => r.expected);
    const effective = interval(hits, attention), recall = interval(hits, positives);
    const meets = name === "cap" ? positives === 0 && attention === 0 :
      positives > 0 && hits === positives && effective?.rate >= 0.85;
    metrics[name] = { trees: rows.length, attention, hits, positives, effective, recall,
      incomplete: count(r => !r.complete), falseAlerts: count(r => r.signal) - hits, meets };
  }
  assert.deepEqual(Object.fromEntries(Object.entries(metrics).map(([k,v]) => [k,v.trees])),
    { inventory: 16, scoped: 16, shared: 16, cap: 8 });
  return { metrics, meetsTarget: Object.values(metrics).every(m => m.meets),
    productionValidated: false };
}

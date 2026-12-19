import assert from "node:assert/strict";
import { audit, evaluate } from "../../skills/mergeproof/scripts/audit.mjs";
import { repo } from "../fixtures.mjs";
import { tally } from "../mergeproof-bench/score.mjs";
import { cases } from "./cases.mjs";

function violation(read, endpoints) {
  if (endpoints) {
    const [a, left, b, right, key] = endpoints;
    const x = JSON.parse(read(a));
    const y = JSON.parse(read(b));
    for (const n of [x[left], y[right]])
      assert(Number.isInteger(n) && n >= 0 && n <= 50);
    assert(x[key] && y[key]);
    return x[key] === y[key] && x[left] > y[right];
  }
  // Only read the authored literals. Never import or run the project.
  const value = (file) => Number(read(file).match(/= (\d+);$/)[1]);
  const credit = read("check.js").includes("size - 1") ? 1 : 0;
  return value("batch.js") > value("pool.js") + credit;
}

function trace(r, endpoints) {
  const rule = endpoints ? "inferred-lte" : "source-constraint";
  const comparisons = endpoints ? r.discovery.suggestions : r.semantic.rules;
  assert(comparisons.length <= 1);
  const [comparison] = comparisons;
  if (comparison && endpoints) {
    const [a, left, b, right] = endpoints;
    assert.equal(comparison.op, "lte");
    assert.deepEqual(comparison.left, { file: a, pointer: "/" + left });
    assert.deepEqual(comparison.right, { file: b, pointer: "/" + right });
  } else if (comparison) {
    assert.equal(comparison.file, "check.js");
    assert.equal(comparison.line, 4);
  }
  assert(r.decision.signals.length <= 1);
  const [signal] = r.decision.signals;
  assert.equal(r.findings.length, signal ? 1 : 0);
  if (signal) {
    assert(comparison);
    assert.equal(signal.rule, rule);
    assert.equal(signal.evidence, "E2");
    assert.equal(signal.attribution, "merge-induced");
    const [finding] = r.findings;
    if (endpoints) assert.equal(finding.id, comparison.id);
    else {
      assert.equal(finding.file, comparison.file);
      assert.equal(finding.line, comparison.line);
    }
  }
  return {
    tree: r.tree,
    rule,
    comparison: comparison?.states.candidate ?? null,
    observed: !!signal,
    complete: r.decision.coverage.complete,
    verdict: r.verdict,
    block: r.verdict === "BLOCK",
  };
}

function trial(c, reverse, suppress) {
  const f = repo();
  try {
    const { base, edits, endpoints, ...label } = c;
    f.branches(base, ...(reverse ? [...edits].reverse() : edits));
    const target = f.git("rev-parse", "main");
    const source = f.git("rev-parse", "feature");
    const fails = (ref) =>
      violation((path) => f.git("show", ref + ":" + path), endpoints);
    for (const ref of [f.git("merge-base", target, source), target, source])
      assert.equal(fails(ref), false);
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    assert.equal(fails(tree), c.expected);
    const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true });
    assert.equal(r.tree, tree);
    const result = { ...label, ...trace(r, endpoints) };
    // Exploratory only. Reapply the independent twin's warning to the linked
    // case in memory. The reported baseline never uses a suppression.
    if (suppress?.length) {
      const policy = evaluate(r, { suppress });
      assert.deepEqual(policy.findings, r.findings);
      result.withSuppression = policy.verdict;
      result.suppressed = policy.decision.signals.some((s) => s.suppressed);
    }
    return {
      result,
      fingerprints: r.decision.signals.map((s) => s.fingerprint),
    };
  } finally {
    f.close();
  }
}

const rows = [];
const controls = new Map();
for (const c of cases()) {
  const key = JSON.stringify([c.domain, c.layout, c.offset]);
  const suppress = c.relation === "linked" ? controls.get(key) : undefined;
  if (c.relation === "linked") assert(suppress);
  const forward = trial(c, false, suppress);
  assert.deepEqual(trial(c, true, suppress), forward);
  if (c.relation === "independent") controls.set(key, forward.fingerprints);
  rows.push(forward.result);
}
assert.equal(rows.length, 44);
assert.equal(new Set(rows.map((r) => r.tree)).size, rows.length);
for (const row of rows) console.log(JSON.stringify(row));

const limits = rows.filter((r) => r.rule === "inferred-lte");
const group = (name) => rows.filter((r) => r.relation === name);
const getters = [...group("getter"), ...group("discount")];
const score = (cases) => ({
  ...tally(cases),
  missingComparisons: cases.filter((r) => r.comparison === null).length,
});
const scores = {
  limits: score(limits),
  direct: score(group("direct")),
  getter: score(group("getter")),
  discount: score(group("discount")),
  hypotheticalSharedOnly: tally(limits.map((r) => ({
    expected: r.expected,
    observed: r.observed && r.layout === "shared",
  }))),
  hypotheticalRawGetter: tally(getters.map((r) => ({
    expected: r.expected,
    observed: r.offset > 0,
  }))),
};
console.error(JSON.stringify(scores, null, 2));

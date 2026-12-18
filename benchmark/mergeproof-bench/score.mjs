import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const sha = /^[0-9a-f]{40}$/;
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const json = (name) => JSON.parse(read(name));
const lines = (name) => read(name).trim().split("\n").map(JSON.parse);
export function interval(hits, total) {
  assert(
    Number.isSafeInteger(hits) &&
      Number.isSafeInteger(total) &&
      hits >= 0 &&
      hits <= total,
  );
  if (!total) return null;
  const z = 1.959963984540054,
    p = hits / total,
    d = 1 + (z * z) / total;
  const center = (p + (z * z) / (2 * total)) / d;
  const margin =
    (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / d;
  return {
    hits,
    total,
    rate: p,
    low: Math.max(0, center - margin),
    high: Math.min(1, center + margin),
  };
}
export function tally(cases) {
  const m = {
    tp: 0,
    fp: 0,
    fn: 0,
    tn: 0,
    unscored: 0,
    incomplete: 0,
    identityErrors: 0,
  };
  let safe = 0,
    blocked = 0;
  for (const {
    expected,
    observed,
    complete = true,
    block,
    identity = true,
  } of cases) {
    if (!complete) m.incomplete++;
    if (expected === null) {
      m.unscored++;
      continue;
    }
    assert.equal(typeof expected, "boolean");
    assert.equal(typeof observed, "boolean");
    // A different hit cannot satisfy the oracle. Keep one unit per trial.
    if (!identity) m.identityErrors++;
    if (expected) m[observed && identity ? "tp" : "fn"]++;
    else {
      m[observed ? "fp" : "tn"]++;
      if (typeof block === "boolean") {
        safe++;
        if (block) blocked++;
      }
    }
  }
  return {
    ...m,
    precision: interval(m.tp, m.tp + m.fp),
    recall: interval(m.tp, m.tp + m.fn),
    falseBlocks: interval(blocked, safe),
  };
}
const sorted = (a) =>
  [...a].sort((x, y) =>
    JSON.stringify(x).localeCompare(JSON.stringify(y), "en"),
  );
export function event(expected, actual, complete = true) {
  if (expected === null) return { expected: null, complete };
  assert(Array.isArray(expected) && Array.isArray(actual));
  return {
    expected: expected.length > 0,
    observed: actual.length > 0,
    complete,
    identity:
      !expected.length ||
      !actual.length ||
      JSON.stringify(sorted(expected)) === JSON.stringify(sorted(actual)),
  };
}

export function stats(numbers) {
  const a = [...numbers].sort((x, y) => x - y);
  assert(a.length && a.every((x) => Number.isFinite(x) && x >= 0));
  return {
    n: a.length,
    p50: a[Math.ceil(a.length * 0.5) - 1],
    p95: a[Math.ceil(a.length * 0.95) - 1],
    max: a.at(-1),
  };
}

export function build() {
  const pins = json("pins.json"),
    history = lines("history.jsonl"),
    audits = lines("audits.jsonl");
  const catalog = json("catalog.json"),
    trees = lines("trees.jsonl"),
    mutations = lines("mutations.jsonl");
  const markers = lines("markers.jsonl"),
    comparison = json("compare.json");
  const buckets = new Map(),
    merges = new Set(),
    repairs = new Set(),
    transitions = new Set(),
    external = new Map();
  const totals = {
    projects: 0,
    merges: 0,
    duplicates: 0,
    files: 0,
    skipped: 0,
    extensions: {},
    mirrorRevisions: 0,
    unavailable: 0,
    unpaired: 0,
    duplicateMirrors: 0,
    repairs: 0,
    cleared: 0,
    fields: {},
    markerPaths: markers.length,
    markerFixes: markers.filter((x) => x.repair).length,
  };
  const projects = [],
    disagreements = [],
    repairRows = [];
  function add(cohort, rule, tier, trial) {
    const id = [cohort, rule, tier].join("/");
    if (!buckets.has(id)) buckets.set(id, { cohort, rule, tier, rows: [] });
    buckets.get(id).rows.push(trial);
  }
  assert.equal(pins.length, history.length);
  assert.equal(new Set(pins.map((x) => x.tip)).size, pins.length);
  const hits = new Set();
  for (const [i, p] of history.entries()) {
    const { project, tip, split, counts: c } = p;
    assert.deepEqual(pins[i], { project, tip, split });
    assert(
      sha.test(tip) && ["development", "prior", "holdout"].includes(split),
    );
    assert.equal(c.merges, p.merges.length);
    assert.equal(c.repairs + c.negatives, p.mirrors.length);
    assert(/^[a-f0-9]{64}$/.test(p.sha256));
    if (c.merges) totals.projects++;
    totals.duplicates += c.duplicates;
    totals.mirrorRevisions += c.inspected;
    totals.unavailable += c.unavailable;
    totals.unpaired += c.unpaired;
    for (const [ext, n] of Object.entries(c.extensions ?? {}))
      totals.extensions[ext] = (totals.extensions[ext] ?? 0) + n;
    const projectRows = {};
    const push = (rule, tier, trial) => {
      (projectRows[rule] ??= []).push(trial);
      add(split, rule, tier, trial);
      add("history", rule, tier, trial);
    };
    for (const [
      id,
      a,
      b,
      changed,
      files,
      skipped,
      want,
      found,
      fields,
      signals,
    ] of p.merges) {
      assert(
        [id, a, b].every((x) => sha.test(x)) &&
          !merges.has(id) &&
          files + skipped <= changed,
      );
      merges.add(id);
      totals.files += files;
      totals.skipped += skipped;
      for (const [key, line] of want) hits.add(id + key + ":" + line);
      push(
        "committed-conflict",
        "E2",
        event(files ? want : null, found, !skipped),
      );
      push("package-contract", "E1", event(fields, signals));
    }
    let control = false;
    for (const [id, baseline, field, fix, observed, after] of p.mirrors) {
      assert(sha.test(id) && sha.test(baseline) && (!fix || sha.test(fix)));
      if (fix || !control)
        external.set(project + ":" + id, { field, baseline, fix, split });
      if (!fix) control = true;
      if (transitions.has(id)) {
        totals.duplicateMirrors++;
        continue;
      }
      transitions.add(id);
      if (fix) {
        repairs.add(fix);
        totals.repairs++;
        totals.fields[field] = (totals.fields[field] ?? 0) + 1;
        if (observed && after === false) totals.cleared++;
        repairRows.push({ project, split, id, fix, field, observed, after });
      }
      push("inferred-equal", "E2", { expected: !!fix, observed });
    }
    projects.push({
      project,
      split,
      tip,
      merges: c.merges,
      detectors: Object.fromEntries(
        Object.entries(projectRows).map(([key, rows]) => [key, tally(rows)]),
      ),
    });
  }
  assert.equal(
    Object.values(totals.extensions).reduce((a, b) => a + b, 0),
    totals.files,
  );
  totals.merges = merges.size;
  totals.uniqueFixes = repairs.size;
  for (const m of markers) {
    assert(
      hits.delete(
        m.sha +
          createHash("sha256").update(m.path).digest("hex") +
          ":" +
          m.line,
      ),
    );
    assert(!m.repair || sha.test(m.repair));
  }
  assert.equal(hits.size, 0);
  const runs = [],
    prior = new Set();
  for (const r of audits) {
    const key = r.project + ":" + r.sha;
    const reference = external.get(key);
    assert(
      reference &&
        reference.fix === r.fix &&
        reference.field === r.field &&
        reference.baseline === r.baseline,
    );
    assert(external.delete(key));
    assert.equal(r.before.revision, r.sha);
    assert.equal(r.before.expected, !!r.fix);
    assert.equal(r.after?.revision ?? null, r.fix);
    if (prior.has(r.sha)) continue;
    prior.add(r.sha);
    for (const step of [r.before, r.after].filter(Boolean)) {
      assert(sha.test(step.tree));
      assert(!step.observed || step.evidence === "E2");
      runs.push(step);
      add(
        step === r.before ? "full audit" : "after repair",
        "inferred-equal",
        "E2",
        step,
      );
    }
  }
  assert.equal(external.size, 0);
  totals.auditCosts = {
    ms: stats(runs.map((x) => x.ms)),
    peakKiB: stats(runs.map((x) => x.peakKiB)),
    paths: stats(runs.map((x) => x.paths)),
    incomplete: runs.filter((x) => !x.complete).length,
    other: runs.filter((x) => x.other > 0).length,
  };
  assert.equal(trees.length, catalog.pairs.length);
  assert.equal(new Set(trees.map((r) => r[0])).size, trees.length);
  for (const [i, [tree, observed, verdict]] of trees.entries()) {
    const [a, b, expected] = catalog.pairs[i];
    assert.equal(catalog.records[a][2] === catalog.records[b][2], expected);
    assert(sha.test(tree));
    add("catalog", "identifier-collision", "E2", {
      expected,
      observed,
      block: verdict === "BLOCK",
    });
  }
  assert.equal(
    mutations.length,
    new Set(mutations.map((x) => [x.family, x.delta, x.reverse].join("/")))
      .size,
  );
  for (const m of mutations) {
    const trial = {
      ...m,
      expected: m.supported ? m.expected : null,
      block: m.verdict === "BLOCK",
    };
    add("mutations", m.rule, m.tier, trial);
    if (m.expected !== m.observed) disagreements.push(m);
  }
  const scores = [...buckets.values()].map(({ cohort, rule, tier, rows }) => ({
    cohort,
    rule,
    tier,
    ...tally(rows),
  }));
  const comparisonSummary = [];
  for (const tool of ["MergeProof", "oasdiff", "git"]) {
    const rows = comparison.rows.filter((x) => x.tool === tool);
    assert.equal(
      rows.length,
      tool === "git" ? totals.markerPaths + totals.markerFixes : 12,
    );
    comparisonSummary.push({
      tool,
      ms: stats(rows.map((x) => x.ms)),
      peakKiB: stats(rows.map((x) => x.peakKiB)),
      matches: rows.filter((x) => x.observed === x.expected).length,
    });
  }
  const files = [
    "pins.json",
    "history.jsonl",
    "audits.jsonl",
    "markers.jsonl",
    "catalog.json",
    "trees.jsonl",
    "mutations.jsonl",
    "compare.json",
  ];
  const digests = Object.fromEntries(
    files.map((f) => [f, createHash("sha256").update(read(f)).digest("hex")]),
  );
  return {
    totals,
    scores,
    projects,
    repairRows,
    markers,
    disagreements,
    comparisonSummary,
    digests,
  };
}

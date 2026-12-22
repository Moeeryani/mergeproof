// Run both installed packages on the same real Git trees and check endpoint identity.
// The application blobs are data. Never execute a repository's own code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";
import { cases } from "../cases.mjs";
import { interval } from "../../mergeproof-bench/score.mjs";

const candidateRC = ({ "--rc6": 6, "--rc7": 7 })[process.argv[4]] ?? 5;
const packages = await Promise.all(process.argv.slice(2, 4).map((root) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")))));
assert.equal(packages.length, 2, "Supply installed RC.4 and RC.5 package roots");
const read = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const labels = JSON.parse(read("labels.json"));
const frozen = read("../rc4/candidate.jsonl").trim().split("\n").map(JSON.parse)
  .filter((r) => r.rule === "inferred-lte");
const seen = new Set();

function trial({ base, edits, endpoints, oracle, expected, cohort, original, project }) {
  const f = repo();
  try {
    f.branches(base, ...edits);
    const a = f.git("rev-parse", "main"), b = f.git("rev-parse", "feature");
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    const fails = (ref) => oracle((name) => JSON.parse(f.git("show", ref + ":" + name)));
    for (const ref of [f.git("merge-base", a, b), a, b]) assert.equal(fails(ref), false);
    assert.equal(fails(tree), expected);
    assert(!seen.has(cohort + tree));
    seen.add(cohort + tree);
    if (original) assert.equal(tree, original.tree);
    const [left, field, right, limit] = endpoints;
    const [before, after] = packages.map(({ audit }, index) => {
      function inspect(source, target) {
        const r = audit(source, target, { cwd: f.cwd, evidence: true, deep: true });
        assert.equal(r.version, "0.4.0-rc." + (index ? candidateRC : 4));
        assert.equal(r.tree, tree);
        const complete = r.decision.coverage.complete;
        const candidates = r.discovery.suggestions;
        if (cohort === "configured" && index === 1) {
          assert.deepEqual(candidates.map((s) => s.right.file), [project.destination + ".json"]);
        }
        assert(r.findings.length <= 1);
        assert.equal(r.findings.length, r.decision.signals.length);
        for (const hit of r.findings) {
          const item = candidates.find((s) => s.id === hit.id);
          assert.equal(hit.rule, "inferred-lte");
          assert.equal(item.op, "lte");
          assert.deepEqual(item.left, { file: left, pointer: "/" + field });
          assert.deepEqual(item.right, { file: right, pointer: "/" + limit });
          assert.deepEqual(item.states, {
            base: "pass", target: "pass", source: "pass", candidate: "mismatch",
          });
          const [signal] = r.decision.signals;
          assert.equal(signal.evidence, "E2");
          assert.equal(signal.attribution, "merge-induced");
          assert(!signal.suppressed);
        }
        const observed = !!r.findings.length;
        assert.equal(r.verdict, !complete ? "INCOMPLETE" : observed ? "REVIEW" : "PASS");
        if (original) {
          assert.equal(r.verdict, original.verdict);
          assert.equal(candidates[0]?.states.candidate ?? null, original.comparison);
          assert.equal(observed, original.observed);
        }
        return { observed, complete, verdict: r.verdict };
      }
      const result = inspect(a, b);
      assert.deepEqual(inspect(b, a), result);
      return result;
    });
    return { tree, project: project?.project, expected, before, after };
  } finally {
    f.close();
  }
}

function score(rows, version) {
  const correct = rows.filter((r) => r.expected && r[version].observed).length;
  const manual = rows.filter((r) => r[version].observed || !r[version].complete).length;
  const positives = rows.filter((r) => r.expected).length;
  const effective = interval(correct, manual);
  const recall = interval(correct, positives);
  const incomplete = rows.filter((r) => !r[version].complete).length;
  return { effective, recall, incomplete, meetsTarget: effective.rate >= 0.85 && recall.rate === 1 };
}

const groups = { original: [], guarded: [], configured: [] };
for (const c of cases()) {
  if (!c.endpoints) continue;
  const [a, x, b, y, id] = c.endpoints;
  const oracle = (data) => {
    const l = data(a), r = data(b);
    return l[id] === r[id] && l[x] > r[y];
  };
  const original = frozen[groups.original.length];
  assert.equal(c.expected, original.expected);
  groups.original.push(trial({ ...c, oracle, cohort: "original", original }));
  const base = { ...c.base };
  if (id === "service") {
    base["guard.mjs"] = 'import request from "./' + a + '";\nimport provider from "./' + b + '";\n' +
      'if (request.service === provider.service && request.pageSize > provider.maxPageSize) throw Error();\n';
  }
  groups.guarded.push(trial({ ...c, base, oracle, cohort: "guarded" }));
}
for (const project of labels) {
  const { caller, variable, environment, destination, providers } = project;
  const client = (pageSize) => ({
    "operation.json": { service: caller, pageSize, targetAddress: "${" + variable + "}", environment },
  });
  const server = ([service, servicePort], maxPageSize) => ({
    [service + ".json"]: { service, servicePort, maxPageSize },
  });
  for (const changed of providers) {
    for (const size of [9, 10, 11]) {
      groups.configured.push(trial({
        cohort: "configured", project,
        base: { ...client(2), ...server(providers[0], 20), ...server(providers[1], 20) },
        edits: [client(size), server(changed, 10)],
        endpoints: ["operation.json", "pageSize", changed[0] + ".json", "maxPageSize"],
        expected: size > 10 && changed[0] === destination,
        oracle: (data) => data("operation.json").pageSize > data(destination + ".json").maxPageSize,
      }));
    }
  }
}
assert.deepEqual(Object.values(groups).map((rows) => rows.length), [32, 32, 12]);
const output = {};
for (const [name, rows] of Object.entries(groups)) {
  const before = score(rows, "before"), after = score(rows, "after");
  assert.equal(after.recall.rate, 1);
  if (name === "original") assert.deepEqual(before, after);
  else {
    assert(after.meetsTarget);
    assert.equal(after.incomplete, 0);
  }
  output[name] = { before, after, rows };
}
console.log(JSON.stringify(output, null, 2));

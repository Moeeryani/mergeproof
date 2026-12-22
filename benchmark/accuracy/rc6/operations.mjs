// Paired controls from PLAN.md. No labels or policies are passed to the tool.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";
import { interval } from "../../mergeproof-bench/score.mjs";

const packages = await Promise.all(process.argv.slice(2, 4).map((root) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")))));
assert.equal(packages.length, 2);
const trees = new Set();
const client = (pageSize) => ({ "request.json": { service: "api", pageSize } });
const server = (maxPageSize) => ({ "service.json": { service: "api", maxPageSize } });
const imports = 'import q from "./request.json" with { type: "json" };\n' +
  'import p from "./service.json" with { type: "json" };\n';
const bodies = {
  cap: "let n = q.pageSize;\nif (n > p.maxPageSize) n = p.maxPageSize;\nexport default n;\n",
  reject: "if (q.pageSize > p.maxPageSize) throw Error();\n",
};

function trial(kind, request, threshold) {
  const f = repo();
  try {
    const count = kind === "count";
    const right = count ? (totalDocs) => ({ "service.json": { service: "api", totalDocs } }) : server;
    const module = count ? {} : { "apply.mjs": imports + bodies[kind] };
    f.branches({ ...client(10), ...right(count ? 250 : 120), ...module }, client(request), right(threshold));
    const a = f.git("rev-parse", "main"), b = f.git("rev-parse", "feature");
    const base = f.git("merge-base", a, b);
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    assert(!trees.has(tree));
    trees.add(tree);
    function oracle(ref) {
      const read = (file) => JSON.parse(f.git("show", ref + ":" + file));
      const n = read("request.json").pageSize;
      const limit = read("service.json")[count ? "totalDocs" : "maxPageSize"];
      assert(Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(limit) && limit > 0);
      const fails = kind === "reject" && n > limit;
      return { fails, effectiveLimit: fails ? null : kind === "cap" ? Math.min(n, limit) : n };
    }
    for (const ref of [base, a, b]) assert.equal(oracle(ref).fails, false);
    const expected = oracle(tree);
    assert.equal(expected.fails, kind === "reject" && request > threshold);
    if (request === 100 && kind === "cap") assert.equal(expected.effectiveLimit, threshold);
    if (count) assert.equal(expected.effectiveLimit, 200);
    const [before, after] = packages.map(({ audit }, i) => {
      function check(source, target) {
        const r = audit(source, target, { cwd: f.cwd, evidence: true, deep: true });
        assert.equal(r.version, "0.4.0-rc." + (i && process.argv[4] === "--rc7" ? 7 : 5 + i));
        assert.equal(r.tree, tree);
        assert.equal(r.base, base);
        assert.equal(r.findings.length, r.decision.signals.length);
        assert(r.findings.length <= 1);
        const [hit] = r.findings;
        if (hit) {
          assert.equal(hit.rule, "inferred-lte");
          const cmp = r.discovery.suggestions.find((item) => item.id === hit.id);
          assert.equal(cmp.op, "lte");
          assert.deepEqual(cmp.left, { file: "request.json", pointer: "/pageSize" });
          assert.deepEqual(cmp.right, { file: "service.json", pointer: "/maxPageSize" });
          assert.deepEqual(hit.states, { base: "pass", target: "pass", source: "pass", candidate: "mismatch" });
          const [signal] = r.decision.signals;
          assert.equal(signal.evidence, "E2");
          assert.equal(signal.attribution, "merge-induced");
          assert(!signal.suppressed);
        }
        const complete = r.decision.coverage.complete;
        assert.equal(r.verdict, !complete ? "INCOMPLETE" : hit ? "REVIEW" : "PASS");
        return r.verdict;
      }
      const result = check(a, b);
      assert.equal(check(b, a), result);
      return result;
    });
    return { tree, kind, request, threshold, ...expected, before, after };
  } finally {
    f.close();
  }
}

const rows = [];
for (const cap of [20, 40])
  for (const size of [cap - 1, cap, cap + 1, 100])
    for (const kind of ["cap", "reject"])
      rows.push(trial(kind, size, cap));
function measure(key) {
  const positives = rows.filter((row) => row.fails);
  const hits = positives.filter((row) => row[key] === "REVIEW").length;
  const incomplete = rows.filter((row) => row[key] === "INCOMPLETE").length;
  const manual = rows.filter((row) => row[key] !== "PASS").length;
  return { effective: interval(hits, manual), recall: interval(hits, positives.length), incomplete };
}
const before = measure("before"), after = measure("after");
assert.equal(rows.length, 16);
assert.equal(after.recall.total, 4);
assert.equal(after.recall.rate, 1);
assert(after.effective.rate >= 0.85);
assert.equal(after.incomplete, 0);
const count = trial("count", 200, 100);
assert.equal(count.after, "PASS");
console.log(JSON.stringify({ before, after, rows, count }, null, 2));

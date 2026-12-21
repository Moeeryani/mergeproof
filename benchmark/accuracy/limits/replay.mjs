// Use trusted package roots only. Project histories and labels are data.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";

const file = (name) => readFileSync(new URL(name, import.meta.url), "utf8").trim();
const load = (root, name) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts", name + ".mjs")));
const [, , original, candidate] = process.argv;
const packages = await Promise.all([original, candidate].map((root) => load(root, "audit")));
const { javascript } = await load(candidate, "javascript");
const { numericValue } = await load(candidate, "numeric");
const results = new Map();

function trial(kind, base, one, two) {
  const f = repo();
  try {
    f.branches(base, one, two);
    const target = f.git("rev-parse", "main"), source = f.git("rev-parse", "feature");
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    if (results.has(tree)) return results.get(tree);
    const [before, after] = packages.map(({ audit }) => {
      function inspect(a, b) {
        const r = audit(a, b, { cwd: f.cwd, deep: true, evidence: true });
        assert.equal(r.tree, tree);
        assert.deepEqual(r.gaps, []);
        assert.equal(r.decision.coverage.complete, r.verdict !== "INCOMPLETE");
        if (kind === "rounding") {
          assert.equal(r.semantic.rules.length, 1);
          assert.equal(r.semantic.rules[0].states.candidate,
            r.verdict === "INCOMPLETE" ? "unknown" : "pass");
        }
        assert.equal(r.findings.length, Number(r.verdict === "REVIEW"));
        for (const row of r.findings) {
          assert.equal(row.rule, "inferred-lte");
          assert.deepEqual(row.states, {
            base: "pass", source: "pass", target: "pass", candidate: "mismatch",
          });
        }
        return r.verdict;
      }
      const forward = inspect(source, target);
      assert.equal(inspect(target, source), forward);
      return forward;
    });
    const result = { kind, tree, before, after };
    results.set(tree, result);
    return result;
  } finally {
    f.close();
  }
}
const record = (row) => console.log(JSON.stringify(row));
const operations = JSON.parse(file("implementations.json"));
const imports = 'import a from "./request.json" with { type: "json" };\n' +
  'import b from "./provider.json" with { type: "json" };\n';
const programs = {
  min: imports + "export default Math.min(a.pageSize, b.maxPageSize);",
  range: imports + "if (a.pageSize > b.maxPageSize) throw new RangeError();",
};
const client = (pageSize) => ({ "request.json": { service: "catalog", pageSize } });
const server = (maxPageSize) => ({ "provider.json": { service: "catalog", maxPageSize } });
for (const line of file("../review/labels.jsonl").split("\n")) {
  const { project, request, maximum, outcome } = JSON.parse(line);
  assert(request > 1 && maximum > 0);
  const operation = operations[project][3];
  assert(Object.hasOwn(programs, operation));
  for (const kind of ["bare", "source"]) {
    const code = kind === "bare" ? {} : { "consume.mjs": programs[operation] };
    const base = { ...client(1), ...server(Math.max(request, maximum) + 1), ...code };
    const row = trial(kind, base, client(request), server(maximum));
    record({ project, request, maximum, outcome, ...row });
  }
}

for (const [project, , line, , chargeUnit, limitUnit, compatible] of JSON.parse(file("units.json"))) {
  const left = (charge) => ({ "charge.json": { charge, chargeUnit } });
  const right = (limit) => ({ "bound.json": { limit, limitUnit } });
  const row = trial("units", { ...left(1), ...right(16) }, left(10), right(5));
  record({ project, line, chargeUnit, limitUnit, compatible, ...row });
}

const rounding = { round: Math.round, ceil: Math.ceil, floor: Math.floor };
for (const [line, op, n, digits, expected] of JSON.parse(file("rounding.json"))) {
  assert(Object.hasOwn(rounding, op));
  const scale = 10 ** digits;
  const input = (n) => ({ "input.js": "export const n = " + n });
  const upper = (cap) => ({ "bound.js": "export const cap = " + cap });
  const check = 'import {n} from "./input.js"; import {cap} from "./bound.js";\n' +
    "const scale = " + scale + "; const read = () => Math." + op + "(n * scale) / scale;\n" +
    "if (read() > cap) throw new RangeError();";
  const row = trial("rounding", { ...input(0), ...upper(10), "check.js": check },
    input(n), upper(3));
  const model = JSON.parse(JSON.stringify(javascript("check.js", check)));
  model.values.n = n;
  const value = numericValue({ call: "read" }, "check.js",
    (file, key) => ({ file, key, model }), () => model);
  assert.equal(value, rounding[op](n * scale) / scale);
  record({ line, op, n, digits, expected, value, ...row });
}
console.error(results.size, "distinct Git trees");

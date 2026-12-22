// Execute only the two fixed modules below with data from the local generator.
// No project source, module URL or code from a supplied Git tree is evaluated.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";
import { interval } from "../../mergeproof-bench/score.mjs";
import { cases } from "../cases.mjs";

const roots = process.argv.slice(2);
assert.equal(roots.length, 2, "Supply installed RC.6 and RC.7 package roots");
const packages = await Promise.all(roots.map((root) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")))));
const inputs = [...cases()].filter((row) => row.domain === "service");
assert.equal(inputs.length, 16);
const bodies = {
  scoped: 'if (q.service === p.service && q.pageSize > p.maxPageSize) throw Error("oversize");',
  shared: 'if (q.pageSize > p.maxPageSize) throw Error("oversize");',
  capped: "export default Math.min(q.pageSize, p.maxPageSize);",
};
const execute = `
const results = [];
for (let i = 0; i < 4; i++) {
  try {
    const mod = await import("./" + i + "/caller.mjs");
    results.push({ rejected: false, value: mod.default ?? null });
  } catch (e) {
    if (e.message !== "oversize") throw e;
    results.push({ rejected: true, value: null });
  }
}
console.log(JSON.stringify(results));
`;
const trees = new Set();
function trial(kind, { base, edits, endpoints, layout, relation, offset }) {
  const f = repo(), execution = repo();
  const [client, , provider] = endpoints;
  const code = {
    "config.mjs": 'export { default as request } from "./' + client + '" with { type: "json" };\n' +
      'export { default as capacity } from "./' + provider + '" with { type: "json" };\n',
    "caller.mjs": 'import { capacity as p, request as q } from "./config.mjs";\n' + bodies[kind] + "\n",
  };
  try {
    f.branches({ ...base, ...code }, ...edits);
    const a = f.git("rev-parse", "main"), b = f.git("rev-parse", "feature");
    const ancestor = f.git("merge-base", a, b);
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    assert(!trees.has(tree));
    trees.add(tree);
    const expected = [ancestor, a, b, tree].map((ref, i) => {
      const data = {};
      for (const name of [client, provider]) data[name] = JSON.parse(f.git("show", ref + ":" + name));
      for (const [name, text] of Object.entries(code)) assert.equal(f.git("show", ref + ":" + name), text.trim());
      for (const [name, content] of Object.entries({ ...code, ...data })) {
        const path = resolve(execution.cwd, String(i), name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content));
      }
      const size = data[client].pageSize, limit = data[provider].maxPageSize;
      assert(Number.isSafeInteger(size) && Number.isSafeInteger(limit));
      const rejected = i === 3 && offset > 0 &&
        (kind === "shared" || (kind === "scoped" && relation === "linked"));
      return { rejected, value: kind === "capped" ? Math.min(size, limit) : null };
    });
    const actual = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", execute], {
      cwd: execution.cwd, timeout: 15000, encoding: "utf8", env: { SystemRoot: process.env.SystemRoot },
    }));
    assert.deepEqual(actual, expected);
    const [before, after] = packages.map(({ audit }, i) => {
      function check(source, target) {
        const r = audit(source, target, { cwd: f.cwd, evidence: true, deep: true, impact: true });
        assert.equal(r.version, "0.4.0-rc." + (6 + i));
        assert.equal(r.base, ancestor);
        assert.equal(r.tree, tree);
        const complete = r.decision.coverage.complete;
        assert(r.findings.length <= 1);
        assert.equal(r.findings.length, r.decision.signals.length);
        const [hit] = r.findings;
        if (hit) {
          assert.equal(hit.rule, "inferred-lte");
          const pair = r.discovery.suggestions.find((item) => item.id === hit.id);
          assert.deepEqual(pair.left, { file: client, pointer: "/pageSize" });
          assert.deepEqual(pair.right, { file: provider, pointer: "/maxPageSize" });
          assert.deepEqual(hit.states, { base: "pass", target: "pass", source: "pass", candidate: "mismatch" });
          assert.equal(r.decision.signals[0].attribution, "merge-induced");
          assert(!r.decision.signals[0].suppressed);
        }
        assert.equal(r.verdict, !complete ? "INCOMPLETE" : hit ? "REVIEW" : "PASS");
        return { observed: !!hit, verdict: r.verdict, complete };
      }
      const result = check(a, b);
      assert.deepEqual(check(b, a), result);
      return result;
    });
    assert(after.complete && after.observed === actual[3].rejected);
    return { tree, layout, relation, offset, actual, before, after };
  } finally {
    f.close();
    execution.close();
  }
}

function metrics(rows, key) {
  const positive = rows.filter((row) => row.actual[3].rejected);
  const hits = positive.filter((row) => row[key].observed).length;
  const manual = rows.filter((row) => row[key].observed || !row[key].complete).length;
  return { effective: interval(hits, manual), recall: interval(hits, positive.length),
    incomplete: rows.filter((row) => !row[key].complete).length, manual };
}
const groups = {};
for (const kind of Object.keys(bodies)) {
  const rows = inputs.map((input) => trial(kind, input));
  const before = metrics(rows, "before"), after = metrics(rows, "after");
  if (kind === "capped") assert.equal(after.manual, 0);
  else {
    assert.equal(after.recall.total, kind === "shared" ? 8 : 4);
    assert.equal(after.recall.rate, 1);
    assert(after.effective.rate >= 0.85);
  }
  groups[kind] = { before, after, rows };
}
assert.equal(trees.size, 48);
console.log(JSON.stringify(groups, null, 2));

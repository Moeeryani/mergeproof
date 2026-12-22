import assert from "node:assert/strict";
import test from "node:test";
import { repo } from "../benchmark/fixtures.mjs";
import { audit, scan } from "../skills/mergeproof/scripts/audit.mjs";

const bridge = 'export { default as client } from "../query.json" with { type: "json" };\n' +
  'export { default as api } from "../provider.json" with { type: "json" };\n';
const imports = 'import { api as p, client as q } from "./config/index.mjs";\n';
const cap = "export default Math.min(q.pageSize, p.maxPageSize);";
const guard = "if (q.service === p.service && q.pageSize > p.maxPageSize) throw Error();";
const hard = "if (q.pageSize > p.maxPageSize) throw Error();";
const rule = { id: "hard", op: "lte", left: { file: "query.json", pointer: "/pageSize" },
  right: { file: "provider.json", pointer: "/maxPageSize" } };
function fixture(t, { client, other, edit, incoming, index = bridge, caller = imports + guard } = {}) {
  const f = repo();
  t.after(f.close);
  const request = (pageSize) => ({ "query.json": { service: "app", pageSize, ...client } });
  const provider = (maxPageSize) => ({ "provider.json": { service: "api", maxPageSize } });
  const code = caller ? { "config/index.mjs": index, "main.mjs": caller } : {};
  f.branches({ ...request(10), ...provider(120), ...code, ...other },
    { ...request(100), ...edit }, { ...provider(20), ...incoming });
  return f.cwd;
}
const review = (cwd, a = "main", b = "feature") => audit(a, b, { cwd, evidence: true, deep: true });

test("trace two renamed JSON exports through one immutable module in both orders", async (t) => {
  for (const [body, client, verdict] of [[cap, {}, "PASS"], [guard, {}, "PASS"],
    [guard, { service: "api" }, "REVIEW"], [hard, {}, "REVIEW"]]) {
    const cwd = fixture(t, { caller: imports + body, client });
    for (const r of [review(cwd), review(cwd, "feature", "main"), await scan("feature", "main", { cwd })]) {
      assert.equal(r.verdict, verdict, JSON.stringify([body, r.decision.coverage, r.gaps, r.findings, r.semantic]));
      if (verdict === "REVIEW") assert.deepEqual(r.findings.map((x) => x.rule), ["inferred-lte"]);
    }
  }
});

test("uncertain forwarding and competing consumers retain the original warning", (t) => {
  for (const options of [
    { index: bridge + "use();\n" },
    { index: bridge.replace("default", "other") },
    { index: bridge.replace("query", "different"), other: { "different.json": {} } },
    { index: bridge.replace("query", "%71uery") },
    { index: bridge.replace("query", "../query") },
    { index: bridge.replace("query", "provider") },
    { index: bridge.replace("json\"", "json?raw\"") },
    { caller: imports.replace("api as p", "client as p") + cap },
    { caller: imports.replace("config/index", "other") + cap },
    { caller: imports + cap.replace("q.pageSize", 'q["pageSize"]') },
    { caller: imports + cap + hard },
    { edit: { "config/index.mjs": bridge + "\n" } },
    { incoming: { "main.mjs": imports + hard } },
    { other: { "second.mjs": imports + hard } },
    { other: { "handler.py": 'open("query.json")' } },
    { client: { targetService: "api" } },
  ]) {
    const r = review(fixture(t, options));
    assert(r.findings.some((h) => h.rule === "inferred-lte"), JSON.stringify(options));
  }
});

test("a forwarded cap never overrides a declared hard limit", (t) => {
  const r = review(fixture(t, { caller: imports + cap, other: { ".mergeproof.json": { rules: [rule] } } }));
  assert.equal(r.verdict, "BLOCK");
  assert.equal(r.findings[0].rule, "hard");
});

test("file references in Python, PHP and JS retain contradictory routes across snapshots", (t) => {
  const options = { caller: null, client: { targetService: "catalog" },
    other: { "catalog.json": { service: "catalog", maxPageSize: 200 } } };
  assert.equal(review(fixture(t, options)).verdict, "PASS");
  for (const [file, code] of [
    ["app/read.py", 'open("provider.json")'],
    ["app/read.PHP", '<?php file_get_contents("QUERY.json");'],
    ["read.mjs", 'readFileSync("query.json");'],
    ["read.tsx", 'fetch("provider.json");'],
  ]) {
    const cwd = fixture(t, { ...options, edit: { [file]: code } });
    for (const r of [review(cwd), review(cwd, "feature", "main")])
      assert(r.findings.some((hit) => hit.rule === "inferred-lte"), file);
  }
});

test("a scan resolves a traced guard only with numeric operands on every snapshot", async (t) => {
  for (const pageSize of [100, "100"]) {
    const cwd = fixture(t, { caller: imports + hard,
      edit: { "query.json": { service: "app", pageSize } } });
    const r = await scan("feature", "main", { cwd });
    assert.equal(r.semantic.rules.length, 1);
    if (typeof pageSize === "number") {
      assert.deepEqual(r.semantic.rules[0].states,
        { base: "pass", target: "pass", source: "pass", candidate: "fail" });
      assert.equal(r.verdict, "REVIEW");
    } else {
      assert.equal(r.semantic.rules[0].states.candidate, "unknown");
      assert.equal(r.verdict, "INCOMPLETE");
    }
  }
});

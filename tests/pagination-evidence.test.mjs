import assert from "node:assert/strict";
import test from "node:test";
import { repo } from "../benchmark/fixtures.mjs";
import { audit, evaluate, scan } from "../skills/mergeproof/scripts/audit.mjs";

const imports = 'import x from "./client.json"; import y from "./server.json";\n';
const guard = 'if (x.service === y.service && x.pageSize > y.maxPageSize) throw Error();';
const module = (condition) => ({ "check.mjs": imports + condition });
const review = (cwd, a = "main", b = "feature") =>
  audit(a, b, { cwd, deep: true, evidence: true, counterexamples: true });

function trial(t, { client = {}, next = client, code, changed, other, port } = {}) {
  const f = repo();
  t.after(f.close);
  const left = (pageSize, extra) => ({ "client.json": { service: "ui", pageSize, ...extra } });
  const right = (maxPageSize) => ({ "server.json": { service: "data", maxPageSize, servicePort: port } });
  f.branches({ ...left(3, client), ...right(30), ...code, ...other },
    { ...left(16, next), ...changed }, right(12));
  return f.cwd;
}

test("strict matching-service rejection distinguishes disjoint inputs from real violations", async (t) => {
  const code = module(guard);
  for (const [service, expected] of [["ui", "PASS"], ["data", "REVIEW"]]) {
    const cwd = trial(t, { code, client: { service } });
    for (const r of [review(cwd), review(cwd, "feature", "main"), await scan("feature", "main", { cwd })]) {
      assert.equal(r.verdict, expected, JSON.stringify([r.gaps, r.findings]));
      assert.equal(r.decision.coverage.complete, true);
      if (service === "data") {
        assert.equal(r.findings[0].rule, "inferred-lte");
        assert.equal(evaluate(r, { blockOnReview: true }).verdict, "BLOCK");
      } else assert.equal(r.discovery.suggestions.length, 0);
    }
  }
});

test("guard changes, ambiguous identity, other consumers and contradictory routes keep alerts", (t) => {
  for (const options of [
    { changed: module(guard.replace("===", "!==")) },
    { next: { service: "new" } }, { client: { service: "DATA" } },
    { client: { targetService: "data" } }, { client: { targetAddress: "data:80" }, port: 80 },
    { other: { "second.js": imports + "export const size = x.pageSize;" } },
    ...["!==", "=="].map((op) => ({ code: module(guard.replace("===", op)) })),
    ...["||", "&"].map((op) => ({ code: module(guard.replace("&&", op)) })),
    { code: module(guard.replace("y.service", "x.service")) },
    { code: module(guard.replace("x.pageSize", "y.pageSize")) },
    { code: module(guard + " else throw Error();") },
    { code: module(guard.replace("x.service === y.service && ", "")) },
  ]) {
    const r = review(trial(t, { code: module(guard), ...options }));
    assert(r.findings.some((hit) => hit.rule === "inferred-lte"), JSON.stringify(options));
  }
  const rule = { id: "actual", op: "lte", left: { file: "client.json", pointer: "/pageSize" },
    right: { file: "server.json", pointer: "/maxPageSize" } };
  const r = review(trial(t, { code: module(guard), other: { ".mergeproof.json": { rules: [rule] } } }));
  assert.equal(r.verdict, "BLOCK");
});

const provider = { service: "index", servicePort: 9000, maxPageSize: 25 };
const other = { "index.json": provider };
const binding = (URL, PORT = "9000") => ({ targetAddress: "${URL}", environment: { URL, PORT } });

test("a committed address binding selects just the declared provider in both directions", async (t) => {
  for (const URL of ["index:9000", "http://index:9000", "https://index:${PORT}"]) {
    const cwd = trial(t, { client: binding(URL), other });
    for (const r of [review(cwd), review(cwd, "feature", "main"), await scan("feature", "main", { cwd })]) {
      assert.equal(r.verdict, "PASS");
      assert.deepEqual(r.discovery.suggestions.map((s) => s.right.file), ["index.json"]);
      assert.match(r.discovery.suggestions[0].reason, /configured targetAddress/);
    }
  }
  const r = review(trial(t, { client: binding("data:80"), port: 80, other }));
  assert.equal(r.verdict, "REVIEW");
  assert.deepEqual(r.discovery.suggestions.map((s) => s.right.file), ["server.json"]);
});

test("unresolved configuration, conflicting consumers or an unstable destination cannot clear a warning", (t) => {
  const client = binding("index:9000");
  for (const options of [
    { next: binding("index:${PORT}") }, { next: binding("data:9000") },
    { other: { ...other, "copy.json": provider } },
    { client: { ...client, targetService: "data" } },
    { client: { targetAddress: "${URL}" } },
    { client: binding("index:${PORT}", "09000") },
    { code: module("export const limit = y.maxPageSize;") },
    ...["index:9001", "index:9000/", "index:9000@data", "https://index:9000/path",
      "${URL}", "index:${MISSING}", "index:${PORT:-9000}", ["index:9000"], null]
      .map((url) => ({ client: binding(url) })),
  ]) {
    const r = review(trial(t, { client, other, ...options }));
    assert.equal(r.verdict, "REVIEW", JSON.stringify(options));
    assert(r.findings.some((hit) => hit.rule === "inferred-lte"));
  }
});

test("rebinding a variable invalidates suppressions without exposing its value", (t) => {
  const run = (url) => review(trial(t, { client: binding(url), port: 80 }));
  const a = run("data:80"), b = run("internal.example:80");
  const suppress = [a.decision.signals[0].fingerprint];
  assert.equal(evaluate(a, { suppress }).verdict, "PASS");
  assert.equal(evaluate(b, { suppress }).verdict, "REVIEW");
  assert(!JSON.stringify([b.discovery, b.findings, b.decision]).includes("internal.example"));
});

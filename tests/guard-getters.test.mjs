import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repo } from "../benchmark/fixtures.mjs";
import { audit, scan } from "../skills/mergeproof/scripts/audit.mjs";
import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";

function fixture(t, code, value = 17) {
  const f = repo();
  t.after(f.close);
  const request = (n) => ({ "request.js": "export const n = " + n });
  const maximum = (n) => ({ "limit.js": "export const cap = " + n });
  f.branches({
    ...request(4), ...maximum(32),
    "check.js": 'import {n} from "./request"; import {cap} from "./limit";\n' + code,
  }, request(value), maximum(16));
  return f;
}
const review = (f, reverse = false) =>
  audit(reverse ? "main" : "feature", reverse ? "feature" : "main",
    { cwd: f.cwd, deep: true, evidence: true });
const guard = "if (read() > cap) throw Error()";

test("guard getters resolve either operand, arithmetic and exact boundaries", (t) => {
  for (const [code, n, fails] of [
    ["const read = () => n; " + guard, 17, true],
    ["const read = () => n + 1; " + guard, 16, true],
    ["const read = () => n - 1; " + guard, 17, false],
    ["const read = function(){ return cap }; if(n > read()) throw Error()", 17, true],
    ["const read = () => n, max = () => cap; if(read() > max()) throw Error()", 16, false],
  ]) {
    const f = fixture(t, code, n);
    for (const reverse of [false, true]) {
      const r = review(f, reverse);
      assert.equal(r.verdict, fails ? "REVIEW" : "PASS");
      assert.deepEqual(r.semantic.rules[0].states, {
        base: "pass", target: "pass", source: "pass", candidate: fails ? "fail" : "pass",
      });
      assert.equal(r.findings.length, Number(fails));
      if (fails) {
        const [signal] = r.decision.signals;
        assert.equal(signal.rule, "source-constraint");
        assert.equal(signal.attribution, "merge-induced");
        assert.equal(signal.evidence, "E2");
      }
    }
  }
});

test("dynamic, async, impure and non-numeric getters remain unverified", (t) => {
  for (const expr of [
    "() => n * 2", "() => other()", "async () => n", "() => '17'",
    "() => { sideEffect(); return n }", "(n = 20) => n", "() => read()",
    "() => Math.min(n, cap)", "function* () { yield n }",
  ]) {
    const r = review(fixture(t, "const read = " + expr + "; " + guard));
    assert.equal(r.verdict, "INCOMPLETE", expr);
    assert.equal(r.decision.coverage.views[0].unresolved, 1);
    assert.deepEqual(r.findings, []);
  }
});

test("a shadowed getter never borrows the outer value or hides a sibling guard", (t) => {
  const r = review(fixture(t, [
    "const read = () => n;",
    "function f(read) { " + guard + " }",
    "try {} catch(read) { " + guard + " }",
    "{ const read = () => 4; " + guard + " }",
    "for (const read of []) { " + guard + " }",
    guard,
  ].join("\n")));
  assert.deepEqual(r.semantic.rules.map((x) => x.line), [7]);
  assert.equal(r.findings.length, 1);
});

test("getter expressions are resolved per revision on cold and warm scans", async (t) => {
  const f = repo();
  t.after(f.close);
  const check = (expr) => ({ "check.js":
    'import {cap} from "./limit"; const n=16; const read = () => ' + expr + "; " + guard });
  f.branches({ ...check("n - 1"), "limit.js": "export const cap = 32" },
    check("n + 1"), { "limit.js": "export const cap = 16" });
  const dir = mkdtempSync(join(tmpdir(), "mp-guard-"));
  t.after(() => removeTemp(dir));
  const expected = review(f);
  assert.equal(expected.verdict, "REVIEW");
  for (const state of ["cold", "warm"]) {
    const r = await scan("feature", "main", { cwd: f.cwd, cacheDir: join(dir, "index") });
    assert.equal(r.performance.cache.state, state);
    assert.deepEqual(r.findings, expected.findings);
    assert.deepEqual(r.semantic.rules, expected.semantic.rules);
  }
});

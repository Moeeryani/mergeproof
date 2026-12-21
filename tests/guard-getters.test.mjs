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
    "() => n ** external", "() => other()", "async () => n", "() => '17'",
    "() => { sideEffect(); return n }", "(n = 20) => n", "() => read()",
    "() => Math.min(n, external())", "function* () { yield n }",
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
  assert.deepEqual(r.semantic.rules.map((x) => [x.line, x.states.candidate]), [
    [3, "unknown"], [4, "unknown"], [5, "unknown"], [6, "unknown"], [7, "fail"],
  ]);
  assert.equal(r.decision.coverage.views[0].unresolved, 4);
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

test("clamps, conditional caps and direct min keep the actual four-snapshot values", (t) => {
  for (const [expr, expected] of [
    ["Math.min(n, cap)", "pass"],
    ["Math.max(0, Math.min(n, cap))", "pass"],
    ["n > cap ? cap : n", "pass"],
    ["Math.min(n, cap + 1)", "fail"],
    ["Math.max(n, cap)", "fail"],
  ]) {
    const f = fixture(t, "const read = () => " + expr + "; " + guard);
    for (const reverse of [true, false]) {
      const r = review(f, reverse);
      assert.equal(r.verdict, expected === "pass" ? "PASS" : "REVIEW");
      assert.deepEqual(r.semantic.rules[0].states, {
        base: "pass", target: "pass", source: "pass", candidate: expected,
      });
    }
  }
  const inline = fixture(t, "if(Math.min(n, cap) > cap) throw Error()");
  assert.equal(review(inline).semantic.rules[0].states.candidate, "pass");
});

test("resolve imported pure wrappers in the defining module on cold and warm scans", async (t) => {
  const f = repo();
  t.after(f.close);
  f.branches({
    "limit.ts": "export const cap = 32",
    "request.ts": "export const n = 4",
    "wrapper.ts": "const ceiling = 20; export const clip = (value: number) => Math.min(value, ceiling);",
    "check.ts": 'import {n} from "./request"; import {cap} from "./limit";' +
      'import {clip as trim} from "./wrapper"; const ceiling = 1; const size = n + 1;' +
      'const read = () => trim(size); ' + guard,
  }, { "request.ts": "export const n = 16" }, { "limit.ts": "export const cap = 16" });
  const dir = mkdtempSync(join(tmpdir(), "mp-cap-"));
  t.after(() => removeTemp(dir));
  const expected = review(f);
  assert.equal(expected.verdict, "REVIEW");
  for (const state of ["cold", "warm"]) {
    const r = await scan("feature", "main", { cwd: f.cwd, cacheDir: join(dir, "index") });
    assert.equal(r.performance.cache.state, state);
    assert.deepEqual(r.semantic.rules, expected.semantic.rules);
    assert.deepEqual(r.findings, expected.findings);
  }
});

test("shadowed or mutated built-ins, recursive aliases and dynamic calls cannot prove a cap", (t) => {
  for (const code of [
    "const Math={min:(n)=>n}; const read=()=>Math.min(n,cap);",
    "Math.min = () => n; const read=()=>Math.min(n,cap);",
    "const read=()=>Math.min(n, cap, other());",
    "const read=()=>Math.min(...values);",
    "const read=()=>Math.min(read(), cap);",
    "const x=y, y=x, read=()=>x;",
    "const wrap = (n) => { throw Error() }; const read=()=>wrap(n);",
    "const wrap = (n) => n; const read=()=>wrap();",
    "const read = () => sideEffect() ? cap : n;",
  ]) {
    const r = review(fixture(t, code + guard));
    assert.equal(r.verdict, "INCOMPLETE", code);
    assert.equal(r.semantic.rules[0].states.candidate, "unknown");
  }
});

test("compound numeric expressions agree with direct JS for both merge directions", (t) => {
  const n = 17, cap = 16;
  for (const [expr, actual] of [
    ["n * 2 - 4", n * 2 - 4],
    ["Math.abs(-n) % 17", Math.abs(-n) % 17],
    ["Math.floor(+n * 0.99)", Math.floor(+n * 0.99)],
    ["Math.ceil(n / 1.05)", Math.ceil(n / 1.05)],
    ["Math.round(n / 2) * 2", Math.round(n / 2) * 2],
    ["Math.trunc(n / 2) * 2", Math.trunc(n / 2) * 2],
    ["Math.min(n * 1.5, cap)", Math.min(n * 1.5, cap)],
    ["n > cap ? cap + 1 : n", n > cap ? cap + 1 : n],
  ]) {
    const f = fixture(t, "if ((" + expr + ") > cap) throw Error()");
    for (const reverse of [true, false]) {
      const r = review(f, reverse);
      assert.equal(r.verdict, actual > cap ? "REVIEW" : "PASS", expr);
      assert.deepEqual(r.semantic.rules[0].states, {
        base: "pass", target: "pass", source: "pass",
        candidate: actual > cap ? "fail" : "pass",
      }, expr);
    }
  }
  const r = review(fixture(t, "if (n * 2 > 32) throw Error()"));
  assert.equal(r.semantic.rules[0].states.candidate, "fail");
});

test("unsupported numeric results, dynamic inputs and mutated Math stay unknown", (t) => {
  for (const code of [
    "const read = () => n / 0;",
    "const read = () => n % 0;",
    "const read = () => n * 1e308;",
    "const read = () => Math.abs(n, cap);",
    "const read = () => Math.round(other() * 2);",
    "const read = () => Math.floor('17');",
    "const read = () => Math.random() * n;",
    "const read = () => Math.round(n); function f(x = (Math.round = other)) {}",
    "const read = () => Math.abs(n); globalThis['Math'].abs = other;",
    "const read = () => Math.ceil(n); const alias = Math;",
    "const read = () => Math.trunc(n); const Math = other;",
  ]) {
    const r = review(fixture(t, code + guard));
    assert.equal(r.verdict, "INCOMPLETE", code);
    assert.equal(r.semantic.rules[0].states.candidate, "unknown");
  }
});

test("typed scaled getters survive a cache round trip and do not capture locals", async (t) => {
  const f = repo();
  t.after(f.close);
  f.branches({
    "limit.ts": "export const cap = 32",
    "request.ts": "export const n = 4",
    "check.ts": 'import {cap} from "./limit"; import {n} from "./request";' +
      'const read = () => Math.round((n as number) * 10) / 10;' +
      'function f(n: number) { if (n * 2 > cap) throw Error() } ' + guard,
  }, { "request.ts": "export const n = 16.97" }, { "limit.ts": "export const cap = 16" });
  const dir = mkdtempSync(join(tmpdir(), "mp-scaled-"));
  t.after(() => removeTemp(dir));
  for (const state of ["cold", "warm"]) {
    const r = await scan("feature", "main", { cwd: f.cwd, cacheDir: join(dir, "index") });
    assert.equal(r.performance.cache.state, state);
    assert.equal(r.verdict, "REVIEW");
    assert.deepEqual(r.semantic.rules.map((x) => x.states.candidate), ["fail"]);
  }
});

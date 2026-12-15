import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { classify } from "../skills/mergeproof/scripts/runtime.mjs";
test("distinguish missing evidence, unstable runs, existing and fixed defects", () => {
  for (const [key, c] of Object.entries({
    pppf: "integration",
    ppff: "incoming",
    pfff: "existing",
    fffp: "fixed",
    pppp: "passing",
    pppu: "unstable",
    pppx: "incomplete",
  })) {
    const [base, target, source, candidate] = key
      .split("")
      .map((x) => ({ p: "pass", f: "fail", u: "unstable" })[x]);
    assert.equal(classify({ base, target, source, candidate }), c);
  }
});
for (const runner of ["unittest", "pytest", "phpunit", "jest", "vitest"]) {
  const image = process.env["MP_" + runner.toUpperCase()];
  test(
    "four snapshots in " + runner,
    {
      skip:
        runner === "unittest" ? process.env.MERGEPROOF_DOCKER !== "1" : !image,
    },
    (t) => {
      const py = ["unittest", "pytest"].includes(runner);
      const check = py
        ? "test_cart.py"
        : runner === "phpunit"
          ? "CartTest.php"
          : "cart.test.js";
      const source = py
        ? `import unittest, json, pathlib
class CartTest(unittest.TestCase):
 def test_limit(self):
  self.assertLessEqual(json.loads(pathlib.Path('a.json').read_text()),json.loads(pathlib.Path('b.json').read_text()))
`
        : runner === "phpunit"
          ? `<?php
class CartTest extends PHPUnit\\Framework\\TestCase{
 public function testLimit(): void {
  self::assertTrue((int)file_get_contents('a.json') <= (int)file_get_contents('b.json'));
 }
}`
          : "test('limit',()=>expect(require('./a.json')).toBeLessThanOrEqual(require('./b.json')))";
      const f = repo();
      t.after(f.close);
      f.branches(
        { [check]: source, "package.json": {}, "a.json": 100, "b.json": 108 },
        { "a.json": 106 },
        { "b.json": 102 },
      );
      const r = audit("feature", "main", { cwd: f.cwd, runner, check, image });
      assert.deepEqual(r.runtime.states, {
        base: "pass",
        target: "pass",
        source: "pass",
        candidate: "fail",
      });
      assert.equal(r.runtime.classification, "integration");
      assert.equal(r.verdict, "BLOCK");
    },
  );
}

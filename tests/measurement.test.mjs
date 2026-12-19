import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { cases, mutate } from "../benchmark/mergeproof-bench/mutations.mjs";
import {
  event,
  interval,
  tally,
  stats,
} from "../benchmark/mergeproof-bench/score.mjs";

const read = (name) =>
  readFileSync(
    new URL("../benchmark/mergeproof-bench/" + name, import.meta.url),
    "utf8",
  );
const rows = (name) => read(name).trim().split("\n").map(JSON.parse);
const saved = rows("mutations.jsonl");
for (const [i, c] of cases.entries()) {
  test(
    "mutation " +
      c.family +
      " · delta " +
      c.delta +
      " · " +
      (c.reverse ? "incoming charge" : "incoming limit"),
    () => {
      const result = mutate(c);
      assert.equal(result.expected, c.delta > 0 && c.family !== "unrelated");
      if (result.supported && c.family !== "unrelated") {
        assert.equal(result.observed, result.expected);
        assert.equal(
          result.verdict,
          !result.expected
            ? "PASS"
            : c.family === "configured"
              ? "BLOCK"
              : "REVIEW",
        );
      }
      // Keep beta.2 observations immutable. The exact zero-argument getter
      // is now supported. Compare all original inputs and labels as well.
      const prior = saved[i];
      const expected = c.family === "dynamic"
        ? { ...prior, supported: true, observed: prior.expected,
            verdict: prior.expected ? "REVIEW" : "PASS" }
        : prior;
      assert.deepEqual(result, expected);
    },
  );
}

const { records, pairs } = JSON.parse(read("catalog.json"));
const trees = rows("trees.jsonl");
for (const i of [0, 317, 608, 999, 1000, 1734, 2662, 3251, 4689, 5999]) {
  test("full catalog audit matches projected merge " + i, (t) => {
    const f = repo();
    t.after(f.close);
    function item(index) {
      const [, revision, name, version] = records[index];
      return JSON.stringify({ name, version, revision }) + "\n";
    }
    const [a, b, expected] = pairs[i];
    f.branches({}, { "left.json": item(a) }, { "right.json": item(b) });
    const r = audit("feature", "main", {
      cwd: f.cwd,
      deep: true,
      evidence: true,
    });
    const observed = r.findings.some(
      (x) => x.rule === "identifier-collision" && x.field === "name",
    );
    assert.equal(observed, expected);
    assert.deepEqual([r.tree, observed, r.verdict], trees[i]);
  });
}

test("zero denominator is unavailable, zero hits still have an upper limit", () => {
  assert.equal(interval(0, 0), null);
  assert.ok(Math.abs(interval(0, 10).high - 0.277533) < 0.00001);
  assert.ok(Math.abs(interval(10, 10).low - 0.722467) < 0.00001);
  for (const args of [
    [-1, 1],
    [2, 1],
    [0.5, 1],
    [1, NaN],
  ])
    assert.throws(() => interval(...args));
});
test("missed positives count even when incomplete, unlabeled cases do not", () => {
  const s = tally([
    { expected: true, observed: false, complete: false },
    { expected: null, observed: true },
    { expected: false, observed: false, block: true },
  ]);
  assert.equal(s.fn, 1);
  assert.equal(s.incomplete, 1);
  assert.equal(s.unscored, 1);
  assert.equal(s.recall.rate, 0);
  assert.equal(s.precision, null);
  assert.equal(s.falseBlocks.rate, 1);
});
test("wrong line, missing field, extra event and reordered events", () => {
  const s = tally([
    event([["x", 5]], [["x", 6]]),
    event(["name"], []),
    event([], ["exports"]),
    event(["type", "main"], ["main", "type"]),
  ]);
  assert.equal(s.tp, 1);
  assert.equal(s.fp, 1);
  assert.equal(s.fn, 2);
  assert.equal(s.identityErrors, 1);
  assert.equal(s.precision.rate, 0.5);
  assert.equal(s.recall.rate, 1 / 3);
  assert.equal(s.falseBlocks, null);
});
test("malformed predictions cannot silently become negatives", () => {
  assert.throws(() => tally([{ expected: false }]));
  assert.throws(() => event(["a"], null));
  assert.throws(() => stats([]));
  assert.throws(() => stats([1, -1]));
  assert.deepEqual(stats([8, 1, 3, 2]), { n: 4, p50: 2, p95: 8, max: 8 });
});

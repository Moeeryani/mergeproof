import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demos, render, runDemo } from "../benchmark/playground.mjs";

const page = readFileSync(
  new URL("../examples/playground/index.html", import.meta.url),
  "utf8",
);
const saved = JSON.parse(
  page.match(/<script type="application\/json" id="data">(.+?)<\/script>/)[1],
);

test("offline document is reproducible and escapes embedded data", () => {
  assert.deepEqual(Object.keys(saved), demos);
  assert.equal(page, render(saved));
  const hostile = "</script><img src=x>";
  assert(!render({ value: hostile }).includes(hostile));
  assert.throws(() => runDemo("../checkout", 0));
  assert.throws(() => runDemo("customer", 3));
});
for (const id of demos) {
  for (const option of [0, 1, 2]) {
    test(
      "playground " +
        id +
        " option " +
        option +
        " reproduces the checked tree and evidence",
      () => {
        const r = runDemo(id, option);
        assert.deepEqual(r, saved[id][option]);
        assert.equal(r.snapshots.at(-1).ok, option !== 0);
        assert(r.snapshots.slice(0, -1).every((s) => s.ok));
        if (id === "parallel") {
          assert.equal(new Set(r.orders.map((o) => o.refs.join("/"))).size, 12);
          assert.equal(
            r.orders.filter((o) => o.verdict === "BLOCK").length,
            option === 0 ? 6 : 0,
          );
        } else if (id === "migration") {
          assert.equal(r.verdict, option === 2 ? "PASS" : "REVIEW");
          assert.equal(
            r.signals.some((s) => s.rule === "contract-drift"),
            option !== 2,
          );
        } else {
          assert.equal(r.signals.length, option === 0 ? 1 : 0);
          if (!option) {
            assert.equal(r.signals[0].evidence, "E3");
            assert.equal(r.signals[0].attribution, "merge-induced");
          }
        }
      },
    );
  }
}

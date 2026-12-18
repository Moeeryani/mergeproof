import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { credit } from "../examples/credit-check.mjs";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";

for (const [name, value, state, verdict] of [
  ["excess", 16, "fail", "BLOCK"],
  ["exact credit", 15, "pass", "PASS"],
  ["missing field", null, "missing", "BLOCK"],
  ["unsafe total", Number.MAX_SAFE_INTEGER, "unknown", "INCOMPLETE"],
  ["negative shipping", -1, "unknown", "INCOMPLETE"],
]) {
  test("trusted handbook check · " + name, (t) => {
    const f = repo();
    t.after(f.close);
    f.branches(
      {
        "subtotal.json": { cents: 80 },
        "shipping.json": { cents: 5 },
        "credit.json": { cents: 100 },
      },
      { "subtotal.json": { cents: 85 } },
      { "shipping.json": value === null ? {} : { cents: value } },
    );
    const report = audit("feature", "main", {
      cwd: f.cwd,
      checks: [credit],
      evidence: true,
    });
    const probe = report.probes.find((p) => p.id === "custom/credit");
    assert.equal(probe.states.candidate, state);
    assert.equal(report.verdict, verdict);
    if (state === "fail") {
      assert.deepEqual(probe.states, {
        base: "pass",
        target: "pass",
        source: "pass",
        candidate: "fail",
      });
      assert.equal(report.decision.signals[0].attribution, "merge-induced");
      assert.equal(report.decision.signals[0].evidence, "E3");
    }
  });
}
test("both handbooks use identical commands and the tested check", () => {
  const read = (file) =>
    readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const blocks = (file) =>
    [...read(file).matchAll(/```\w+\n([\s\S]*?)\n```/g)].map((m) => m[1]);
  const en = blocks("docs/handbook.md");
  assert.deepEqual(en, blocks("docs/handbook.ar.md"));
  assert(en.includes(read("examples/credit-check.mjs").trim()));
});

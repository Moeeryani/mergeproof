// Compare decisions over exactly the same raw detector output. Use pinned order.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { evaluate } from "../../../skills/mergeproof/scripts/evidence.mjs";

const [, , cache, output] = process.argv;
const pins = JSON.parse(
  readFileSync(new URL("../../bench/merges.json", import.meta.url)),
);
const baseline = readFileSync(
  new URL("../beta2/candidate.jsonl", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map(JSON.parse);
assert.equal(baseline.length, pins.length);
const seen = new Set();
const stats = {
  projects: pins.length,
  attempts: 0,
  transitions: {},
  limitations: {},
  findings: 0,
  withFindings: 0,
};
const lines = [];
for (const [i, { project, merges }] of pins.entries()) {
  const prior = baseline[i];
  assert.equal(project, prior.project);
  assert.equal(merges.length, prior.rows.length);
  const rows = [];
  for (const [j, [actual, target, source]] of merges.entries()) {
    assert(!seen.has(actual));
    seen.add(actual);
    const r = JSON.parse(
      gunzipSync(readFileSync(join(cache, actual + ".json.gz"))),
    );
    assert.deepEqual(
      [r.recorded, r.target, r.source, r.mode, r.version],
      [actual, target, source, "deep", "0.4.0-alpha.1"],
    );
    assert.deepEqual(
      [
        actual,
        r.verdict,
        r.conflicts.length,
        r.gaps.length,
        r.semantic?.skipped ?? 0,
        r.findings.map((f) => f.rule),
        r.resolutionDelta?.length ?? null,
      ],
      prior.rows[j],
      project + " " + actual,
    );
    const { verdict, decision } = evaluate(r);
    const reasons = [
      "gaps",
      "skipped",
      "diagnostics",
      "excluded",
      "recovered",
      "discoverySkipped",
      "unresolved",
      "ruleLimit",
    ].filter((key) => decision.coverage.views.some((v) => v[key] > 0));
    if (verdict === "PASS")
      assert(!r.findings.length && !reasons.length && r.tree);
    if (r.verdict === "BLOCK") assert.equal(verdict, "BLOCK");
    const transition = r.verdict + " -> " + verdict;
    stats.attempts++;
    stats.transitions[transition] = (stats.transitions[transition] ?? 0) + 1;
    for (const reason of reasons)
      stats.limitations[reason] = (stats.limitations[reason] ?? 0) + 1;
    stats.findings += r.findings.length;
    if (r.findings.length) stats.withFindings++;
    rows.push([actual, r.verdict, verdict, r.findings.length, reasons]);
  }
  lines.push(JSON.stringify({ project, rows }));
}
assert.equal(seen.size, 2000);
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "decisions.jsonl"), lines.join("\n") + "\n", {
  flag: "wx",
});
writeFileSync(
  join(output, "stats.json"),
  JSON.stringify(stats, null, 2) + "\n",
  { flag: "wx" },
);
console.log(stats);

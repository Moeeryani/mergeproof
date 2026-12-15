import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const pins = JSON.parse(
  readFileSync(new URL("./merges.json", import.meta.url)),
);
const seen = new Set();
const totals = {
  projects: pins.length,
  attempted: 0,
  verifiedTrees: 0,
  unsupported: 0,
  verdicts: {},
  withConflicts: 0,
  withGaps: 0,
  withSyntaxSkips: 0,
  resolutionChanges: 0,
  rules: {},
};
const lines = [];
for (const { project, merges } of pins) {
  const data = JSON.parse(
    readFileSync(
      join(process.argv[2], project.replace("/", "--") + ".results.json"),
    ),
  );
  assert.equal(data.project, project);
  assert.deepEqual(
    data.rows.map((x) => x[0]),
    merges.map((x) => x[0]),
  );
  for (const [
    id,
    verdict,
    conflicts,
    gaps,
    skipped,
    rules,
    delta,
  ] of data.rows) {
    assert.ok(!seen.has(id));
    seen.add(id);
    totals.attempted++;
    if (verdict === "error") {
      assert.match(conflicts, /Expected one merge base/);
      totals.unsupported++;
      continue;
    }
    totals.verifiedTrees++;
    totals.verdicts[verdict] = (totals.verdicts[verdict] ?? 0) + 1;
    if (conflicts) totals.withConflicts++;
    if (gaps) totals.withGaps++;
    if (skipped) totals.withSyntaxSkips++;
    if (delta) totals.resolutionChanges++;
    for (const rule of rules)
      totals.rules[rule] = (totals.rules[rule] ?? 0) + 1;
  }
  lines.push(JSON.stringify(data));
}
assert.equal(seen.size, 2000);
if (process.argv[3]) writeFileSync(process.argv[3], lines.join("\n") + "\n");
console.log(JSON.stringify(totals, null, 2));

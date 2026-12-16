// Reconcile a fresh run (or the bundled snapshot) with Git observations by SHA and path.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const here = fileURLToPath(new URL(".", import.meta.url));
const root = process.argv[2] ?? join(here, "beta1");
const read = path => readFileSync(path, "utf8").trim();
const json = path => JSON.parse(read(path));
const rows = path => read(path).split("\n").map(JSON.parse);
const pins = json(join(here, "../bench/merges.json"));
const old = rows(join(here, "v0.3.0.jsonl"));
const history = rows(join(root, "candidate.jsonl"));
const oracle = json(join(root, "oracle.json"));
const details = process.argv[3] ? pins.flatMap(({ project }) =>
  json(join(process.argv[3], project.replace("/", "--") + ".json"))
) : json(join(root, "details.json"));
const evidence = new Map(details.map(item => [item.actual, item]));
assert.equal(evidence.size, details.length);
assert.equal(history.length, pins.length);
const seen = new Set(), predictions = [], changes = [];
let unsupported = 0, reviews = 0, flagged = 0;
for (const [i, pin] of pins.entries()) {
  const { project, rows } = history[i];
  assert.equal(project, pin.project);
  assert.equal(old[i].project, project);
  assert.deepEqual(rows.map(r => r[0]), pin.merges.map(m => m[0]));
  for (const [j, row] of rows.entries()) {
    const [sha, verdict,,,, rules] = row;
    const previous = old[i].rows[j];
    assert.equal(sha, previous[0]);
    assert(!seen.has(sha));
    seen.add(sha);
    if (verdict === "error") {
      assert.deepEqual(row, previous);
      unsupported++;
      continue;
    }
    if (previous[1] === "error") {
      const views = evidence.get(sha)?.views ?? [];
      assert.ok(views.length > 1 && views.length === new Set(views.map(v => v.base)).size);
      assert.ok(views.every(view => !view.gaps.length));
    }
    if (JSON.stringify(row) !== JSON.stringify(previous)) changes.push([project, sha]);
    if (verdict === "REVIEW") {
      reviews++;
      if (rules.length) flagged++;
    }
    const detail = evidence.get(sha);
    if (detail) assert.equal(detail.project, project);
    const findings = detail?.findings ?? [];
    assert.deepEqual(findings.map(f => f.rule), rules);
    evidence.delete(sha);
    for (const f of findings) {
      const item = [sha, f.rule, f.file];
      if (f.rule === "committed-conflict") item.push(f.line);
      else if (f.rule === "package-contract") item.push(f.message.split(" ").at(-1));
      else if (!["manifest-removed", "migration-edit"].includes(f.rule)) continue;
      predictions.push(item);
    }
  }
}
assert.equal(evidence.size, 0);
assert.equal(seen.size, 2000);
assert.equal(oracle.counts.attempts, seen.size);
assert.equal(oracle.counts.unsupported, unsupported);
const remaining = [...oracle.labels];
const extra = [];
for (const item of predictions) {
  const index = remaining.findIndex(x => JSON.stringify(x) === JSON.stringify(item));
  if (index < 0) extra.push(item);
  else remaining.splice(index, 1);
}
console.log(JSON.stringify({ attempts: seen.size, unsupported, reviews, flagged,
  matched: predictions.length - extra.length, extra, missing: remaining, changes }, null, 2));
assert.deepEqual(extra, []);
assert.deepEqual(remaining, []);

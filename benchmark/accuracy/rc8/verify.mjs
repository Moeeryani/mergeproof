import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

const dir = process.argv[2];
const load = file => readFileSync(resolve(dir, file));
const selection = JSON.parse(load("results/selection.json"));
const rows = load("observations.jsonl").toString().trim().split(/\r?\n/).map(JSON.parse);
assert.equal(rows.length, 40);
assert.equal(new Set(rows.map(r => r.merge)).size, 40);
assert.equal(selection.length, 40);
const stats = {};
const count = (s,k) => s[k] = (s[k] ?? 0) + 1;
for (const [i,r] of rows.entries()) {
  for (const [k,v] of Object.entries(selection[i])) assert.equal(r[k], v);
  assert(!r.error);
  const bytes = gunzipSync(load("results/" + r.merge + ".json.gz"));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), r.digest);
  const raw = JSON.parse(bytes);
  assert.equal(raw.tree,r.actual);
  assert.equal(raw.recorded,r.merge);
  for (const k of ["source","target","verdict"]) assert.equal(raw[k],r[k]);
  assert.deepEqual(raw.gaps,r.gaps);
  assert.equal(raw.decision.coverage.complete,r.complete);
  assert.equal(raw.findings.length,r.findings.length);
  assert.equal(raw.impact.checks.length,r.comparisons);
  const s = stats[r.project] ??= {count:0, comparisons:0, passWithoutImpactChecks:0, passWithoutEitherComparison:0, passWithConflict:0, complete:0, conflicts:0, delta:0, outcomes:{}, gaps:{}, findings:{}};
  assert.equal(raw.version, "0.4.0-rc.8");
  assert.equal(raw.dirty, false);
  assert.equal(raw.conflicts.length, r.conflicts);
  assert.equal(raw.changes.length, r.changed);
  assert.equal(raw.resolutionDelta?.length ?? null,r.delta);
  assert.deepEqual(raw.findings.map(({rule,file,origin}) =>
    ({rule,file,...(origin === undefined ? {} : {origin})})), r.findings);
  if (r.verdict === "PASS") {
    assert(r.complete);
    if (!r.comparisons) s.passWithoutImpactChecks++;
    if (!r.comparisons && !raw.decision.comparisons.length) s.passWithoutEitherComparison++;
    if (r.conflicts) s.passWithConflict++;
  }
  s.count++;
  s.complete+=Number(r.complete);
  s.comparisons+=r.comparisons;
  s.conflicts+=Number(r.conflicts>0);
  s.delta+=Number(r.delta>0);
  count(s.outcomes,r.verdict);
  for(const g of r.gaps) count(s.gaps,g);
  for(const f of r.findings) count(s.findings,(f.origin??"unspecified")+"/"+f.rule);
}
assert.equal(Object.keys(stats).length,2);
for (const project of Object.values(stats)) assert.equal(project.count,20);
console.log(JSON.stringify(stats,null,2));

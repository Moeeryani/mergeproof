import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html } from "../skills/mergeproof/scripts/report.mjs";
import { brief } from "../skills/mergeproof/scripts/review.mjs";

function sample(t) {
  const f = repo();
  t.after(f.close);
  return f;
}
function inspect(f) {
  return audit("feature", "main", { cwd: f.cwd, impact: true, evidence: true });
}

test("uncapped path totals and precise diagnostics survive display limits", (t) => {
  const f = sample(t);
  f.branches(
    { "ok.ts": "export const ok=1" },
    { "ok.ts": "export const ok=2" },
    {},
  );
  f.git("switch", "-q", "feature");
  f.commit("broken links", { "target.txt": "missing.ts" });
  const oid = f.git("rev-parse", "HEAD:target.txt");
  const entries = Array.from(
    { length: 105 },
    (_, i) => "120000," + oid + ",link" + i + ".ts",
  );
  f.git("update-index", "--add", ...entries.flatMap((e) => ["--cacheinfo", e]));
  f.git("commit", "-qm", "record links");
  f.git("switch", "-q", "main");
  const r = inspect(f);
  assert.equal(
    r.gaps.filter((g) => g.includes("Unresolved Git link")).length,
    105,
  );
  assert.equal(r.decision.coverage.views[0].gaps, r.gaps.length);
  assert.match(brief(r), /more items. Inspect the full report/);
  assert.equal(r.semantic.skippedFiles.length, r.semantic.skipped);
  assert.equal(new Set(r.semantic.skippedFiles.map((x) => x.file)).size, 105);
  assert.equal(r.verdict, "INCOMPLETE");
  assert.match(brief(r), new RegExp(r.gaps.length + " gaps"));
});

test("differentiate overflow, binary and parse failures from missing Git data", (t) => {
  const f = sample(t);
  f.branches(
    { "tiny.ts": "export const ok=1", "large.ts": "//" + "x".repeat(4000001) },
    {
      "raw.ts": "x\0y",
      "syntax.ts": "export const ++++",
    },
    {},
  );
  const r = inspect(f);
  assert.ok(
    r.gaps.some((g) => g.includes("large.ts") && g.includes("4000000")),
  );
  assert.ok(r.semantic.skippedFiles.some((x) => x.reason === "binary"));
  assert.ok(r.semantic.skippedFiles.some((x) => x.reason === "syntax"));
  assert.equal(r.verdict, "INCOMPLETE");
});

test("deep audit recycles byte windows and expands only eligible data", (t) => {
  const f = sample(t);
  const files = {
    "config.json": { key: 1 },
    "report.json": '{"description":"' + "z".repeat(4100000) + '"}',
  };
  for (let i = 0; i < 17; i++)
    files["background/" + i + ".ts"] =
      "export const x=" + i + "; //" + "a".repeat(2000000);
  f.branches(
    files,
    { "a.ts": "export const n=1", "config.json": { key: 2 } },
    {},
  );
  const r = inspect(f);
  assert.deepEqual(r.gaps, []);
  assert.equal(r.semantic.skipped, 0);
  assert.equal(r.discovery.skipped, 0);
  assert.equal(r.semantic.files, 18);
  assert.equal(r.semantic.readStats.largeJson, 1);
  assert.ok(r.semantic.readStats.evictions > 0);
  assert.ok(r.semantic.readStats.peakBytes <= 32000000);
});

test("expanded audit covers changed code, connected modules and all eligible modules", (t) => {
  const f = sample(t);
  const files = {
    "api.ts": "export function price(){return {usd:1}}",
    "index.ts": 'export {price} from "./api"',
    "consumer.ts": 'import {price} from "./index";price().usd',
  };
  for (let i = 0; i < 3000; i++)
    files["other/" + i + ".ts"] = "export const x=" + i;
  f.branches(
    files,
    { "api.ts": "export function price(){return {eur:1}}" },
    {},
  );
  const r = inspect(f);
  assert.equal(r.semantic.files, 3003);
  assert.equal(r.semantic.schedule.omitted, 0);
  assert.equal(r.semantic.schedule.connected, 2);
  assert.equal(r.semantic.moduleCoverage.changed.covered, 1);
  assert.equal(r.semantic.moduleCoverage.dependencies.covered, 2);
  assert.equal(r.semantic.moduleCoverage.repository.percent, 100);
  assert.match(brief(r), /3003\/3003/);
  assert.match(html(r), /3003\/3003/);
});

test("column coverage handles grouped additions and records unverified row security", (t) => {
  const f = sample(t);
  f.branches(
    { "001.sql": "CREATE TABLE jobs (id uuid);" },
    {
      "002.sql":
        "ALTER TABLE jobs ADD COLUMN amount numeric(10,2), ADD COLUMN result jsonb DEFAULT '{}'; ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;",
    },
    {
      "consumer.py":
        'def load(db):\n    db.execute("SELECT result FROM jobs")\n',
    },
  );
  const r = inspect(f);
  assert.ok(!r.gaps.some((x) => x.includes("Unresolved SQL migration")));
  assert.ok(
    r.edges.some((x) => x.from === "consumer.py" && x.to === "002.sql"),
  );
  assert.match(brief(r), /Row security not verified/);
  assert.match(html(r), /002.sql jobs enable/);
  assert.ok(
    r.impact.manualReview.some(
      (x) => x.file === "002.sql" && x.table === "jobs",
    ),
  );
});

test("valid JS escapes and literal NUL inside fixtures are parsed, malformed bytes stay visible", (t) => {
  const f = sample(t);
  f.branches(
    { "a.ts": "export const n=0" },
    { "a.ts": "export const n='a\0b';" },
    { "b.ts": "\0\0\0binary" },
  );
  const r = inspect(f);
  assert.deepEqual(r.semantic.skippedFiles.map((item) => item.file), ["b.ts"]);
  assert.deepEqual(r.semantic.moduleCoverage.changed.missed, ["b.ts"]);
  assert.equal(r.semantic.skippedFiles[0].reason, "binary");
});

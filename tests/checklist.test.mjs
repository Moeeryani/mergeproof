import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html } from "../skills/mergeproof/scripts/report.mjs";
function fixture(t, extra = {}) {
  const f = repo();
  t.after(f.close);
  f.branches(
    {
      "src/messages/ar.json": '{"title":"{name}"}',
      "src/messages/en.json": '{"title":"{name}"}',
      "old.js": "export const v=1;",
    },
    { "a.js": "export const a=1;" },
    {
      "src/messages/en.json": '{"title":"{id}","new":"hello"}',
      "package.json": '{"dependencies":{"demo":"1.0.0"}}',
      "db/migrations/0001_add.sql": "CREATE TABLE users (id int);",
      "db/migrations/0001_other.sql": "CREATE TABLE jobs (id int);",
      "demo.test.ts": "export const stub=1;",
      ...extra,
    },
  );
  return audit("feature", "main", { cwd: f.cwd, impact: true, evidence: true });
}
test("deep checklist inspects locale keys, parameters, migration numbers and manifest changes without claiming execution", (t) => {
  const r = fixture(t);
  const c = (id) => r.checks.find((x) => x.id === id);
  assert.ok(
    c("32").evidence.some(
      (x) => x.includes("1 missing") && x.includes("1 placeholder"),
    ),
  );
  assert.ok(c("15").evidence.some((x) => x.includes("duplicate")));
  assert.ok(c("29").evidence.some((x) => x.includes("package.json")));
  assert.ok(c("40").evidence.some((x) => x.includes("not executed")));
  assert.ok(r.checks.every((x) => x.status === "Unverified"));
  assert.match(html(r), /1 placeholder/);
});
test("invalid locale data never counts as parity and no values leak into evidence", (t) => {
  const r = fixture(t, {
    "src/messages/ar.json": "[broken",
    "src/messages/en.json": '{"a":"SECRET_SENTINEL"}',
  });
  assert.match(
    JSON.stringify(r.checks.find((x) => x.id === "32").evidence),
    /unavailable/,
  );
  assert.ok(!JSON.stringify(r.checks).includes("SECRET_SENTINEL"));
});
test("trusted scenario results are pinned to the candidate, never promoting partial, missing or skipped evidence", async (t) => {
  const r = fixture(t);
  const { exerciseChecklist } =
    await import("../skills/mergeproof/scripts/checklist.mjs");
  const plan = {
    tree: r.tree,
    id: "32",
    label: "Rendered layouts",
    run: async () => ({ passed: 4, failed: 0, skipped: 0 }),
  };
  await assert.rejects(
    exerciseChecklist(r, [{ ...plan, tree: r.target }]),
    /revision/,
  );
  await assert.rejects(
    exerciseChecklist(r, [
      { ...plan, run: () => ({ passed: 1, failed: 1, skipped: 0 }) },
    ]),
    /failed/,
  );
  await assert.rejects(
    exerciseChecklist(r, [
      { ...plan, run: () => ({ passed: 0, failed: 0, skipped: 1 }) },
    ]),
    /incomplete/,
  );
  const out = await exerciseChecklist(r, [plan]);
  assert.equal(out.checks[31].status, "Unverified");
  assert.equal(out.checks[31].scenarios[0].passed, 4);
  assert.equal(r.checks[31].scenarios, undefined);
  assert.equal(out.verdict, r.verdict);
});
test("rejects stale receipts and cancelled or unfinished scenario runs", async () => {
  const { exerciseChecklist } = await import("../skills/mergeproof/scripts/checklist.mjs");
  const report = { tree: "current", checks: [{ id: "01" }] };
  const result = { passed: 1, failed: 0, skipped: 0 };
  const plan = { tree: report.tree, id: "01", label: "first", run: () => result };
  const previous = await exerciseChecklist(report, [plan]);
  await assert.rejects(exerciseChecklist({ ...previous, tree: "other" }, [
    { ...plan, tree: "other", label: "second" },
  ]), /revision/);
  for (const partial of [{cancelled: 1}, {todo: 1}, {total: 2}, {tree: "other"}]) {
    await assert.rejects(exerciseChecklist(report, [
      { ...plan, run: () => ({ ...result, ...partial }) },
    ]), /incomplete|revision/);
  }
});

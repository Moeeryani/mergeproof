import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { summary, html } from "../skills/mergeproof/scripts/report.mjs";

const pkg = { name: "sample", version: "1.0.0", dependencies: { lib: "1" } };
const base = {
  "package.json": pkg,
  "package-lock.json": { ...pkg, packages: { "": pkg } },
};
function review(t, changes) {
  const f = repo();
  t.after(f.close);
  f.branches(base, {}, changes);
  return audit("feature", "main", { cwd: f.cwd, deep: true });
}

test("retiring both npm files keeps the removal warning without field alerts", t => {
  const r = review(t, { "package.json": null, "package-lock.json": null });
  assert.ok(r.findings.some(x => x.rule === "manifest-removed"));
  assert.ok(!r.findings.some(x => x.rule === "inferred-equal"));
  assert.equal(r.discovery.suggestions.length, 0);
});

test("one-sided deletion or version drift still prompts review", t => {
  for (const changes of [
    { "package-lock.json": null },
    { "package.json": null },
    { "package.json": { ...pkg, version: "2.0.0" } },
  ]) {
    const r = review(t, changes);
    assert.ok(r.findings.some(x => x.rule === "inferred-equal"));
    assert.match(summary(r), /Review flagged changes/);
    assert.doesNotMatch(summary(r), /No automated findings/);
  }
});

test("empty REVIEW explains the checklist without claiming PASS", t => {
  const r = review(t, { "note.txt": "hello" });
  assert.equal(r.verdict, "REVIEW");
  assert.equal(r.findings.length, 0);
  for (const text of [summary(r), html(r)]) {
    assert.match(text, /No automated findings/);
    assert.match(text, new RegExp(r.checks.length + " unverified manual checks"));
  }
  assert.doesNotMatch(summary({ ...r, verdict: "INCOMPLETE" }), /No automated findings/);
});

test("release review baseline reconciles every pinned SHA and mirror observation", async () => {
  const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const { readFileSync } = await import("node:fs");
  const root = new URL("../benchmark/review/", import.meta.url);
  const output = execFileSync(process.execPath, [
    fileURLToPath(new URL("baseline.mjs", root)),
  ], { encoding: "utf8" });
  const results = JSON.parse(output);
  assert.deepEqual(results, JSON.parse(readFileSync(new URL("results.json", root))));
  assert.equal(results.reviewRowsWithFindings + results.reviewRowsWithoutFindings, 1943);
  assert.equal(results.attempts, 2000);
});

test("a target edit survives in the evidence when a recorded merge deletes both files", t => {
  const f = repo();
  t.after(f.close);
  const changed = { ...pkg, version: "2.0.0" };
  f.branches(base, {
    "package.json": changed,
    "package-lock.json": { ...changed, packages: { "": changed } },
  }, { "package.json": null, "package-lock.json": null });
  const target = f.git("rev-parse", "main");
  const actual = f.git("commit-tree", "feature^{tree}", "-p", target, "-p", "feature", "-m", "resolution");
  const r = audit("feature", target, { actual, cwd: f.cwd, deep: true });
  assert.ok(r.findings.some(x => x.rule === "inferred-equal"));
});

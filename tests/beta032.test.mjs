import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { summary, html } from "../skills/mergeproof/scripts/report.mjs";

function fixture(t, base, target = {}, source = {}) {
  const f = repo();
  t.after(f.close);
  f.branches(base, target, source);
  return f;
}
const scan = (f) => audit("feature", "main", { cwd: f.cwd, deep: true });

test("criss-cross histories preserve both best ancestors and their evidence", (t) => {
  const f = fixture(
    t,
    { "a.json": { charge: 1 }, "b.json": { limit: 9 } },
    { "a.json": { charge: 5 } },
    { "b.json": { limit: 2 } },
  );
  const a = f.git("rev-parse", "main"),
    b = f.git("rev-parse", "feature");
  const commit = (tree, first, second) =>
    f.git(
      "commit-tree",
      tree + "^{tree}",
      "-p",
      first,
      "-p",
      second,
      "-m",
      "merge",
    );
  const left = commit(a, a, b),
    right = commit(b, b, a);
  const recorded = commit(b, left, right);
  const r = audit(right, left, { cwd: f.cwd, deep: true, actual: recorded });
  assert.deepEqual(r.mergeBases, [a, b].sort());
  assert.deepEqual(
    r.baseReports.map((x) => x.base),
    r.mergeBases,
  );
  for (const view of r.baseReports)
    assert.equal(view.tree, f.git("rev-parse", recorded + "^{tree}"));
  assert.match(summary(r), /every best merge base/);
  assert.ok(html(r).includes(a) && html(r).includes(b));
  assert.equal(f.git("status", "--porcelain"), "");
});

test("criss-cross merge with conflicting ancestors preserves the candidate conflict", (t) => {
  const f = fixture(t, { f: "0" }, { f: "1" }, { f: "2" });
  const left = f.git(
    "commit-tree",
    "main^{tree}",
    "-p",
    "main",
    "-p",
    "feature",
    "-m",
    "A",
  );
  const right = f.git(
    "commit-tree",
    "feature^{tree}",
    "-p",
    "feature",
    "-p",
    "main",
    "-m",
    "B",
  );
  const r = audit(right, left, { cwd: f.cwd });
  assert.equal(r.baseReports.length, 2);
  assert.equal(r.verdict, "CONFLICT");
  assert.deepEqual(r.conflicts, ["f"]);
});

test("CommonJS scripts, declaration files and large JavaScript are parsed", (t) => {
  const r = scan(
    fixture(
      t,
      {},
      {},
      {
        "index.d.ts": "export const VERSION: string;",
        "entry.cjs": "if (true) return;",
        "cli.js": "#!/usr/bin/env node\nif (true) return;",
        "bundle.js": "/*" + "a".repeat(3359500) + "*/\nconst max = 4;",
      },
    ),
  );
  assert.deepEqual(r.gaps, []);
  assert.equal(r.semantic.parsed, 4);
});

test("test data needs harness evidence and normal syntax failures stay incomplete", (t) => {
  const r = scan(
    fixture(
      t,
      {},
      {},
      {
        "tests/format/demo/format.test.js":
          "runFormatTest(import.meta, ['flow']);",
        "tests/format/demo/bad.js": "export {",
        "tests/format/other/bad.js": "export {",
        "templates/plain.js": "export {",
        "templates/render.js": "{% extends 'base' %}",
        "src/invalid.js": "export {",
      },
    ),
  );
  assert.equal(r.verdict, "INCOMPLETE");
  assert.deepEqual(r.semantic.nonModules.map((x) => x.file).sort(), [
    "templates/render.js",
    "tests/format/demo/bad.js",
  ]);
  assert.ok(r.semantic.skipped > 0);
  assert.match(summary(r), /formatter input/);
  assert.match(html(r), /server template/);
});

test("recoverable TypeScript diagnostics remain visible and cannot prove a contract", (t) => {
  const r = scan(
    fixture(
      t,
      {},
      {},
      {
        "input.tsx": "global.route<RouteName> = () => 1;",
        "types.d.ts":
          "import type * as Lib from 'a'; import type * as Lib from 'b';",
      },
    ),
  );
  assert.equal(r.semantic.diagnostics.length, 2);
  assert.equal(r.semantic.parsed, 0);
  assert.match(summary(r), /no contract inference/);
  assert.match(html(r), /VarRedeclaration/);
  assert.equal(r.semantic.rules.length, 0);
});

test("repeated review prompts retain every path and every structured finding", (t) => {
  const r = scan(
    fixture(
      t,
      { "a/package.json": {}, "b/package.json": {} },
      {},
      { "a/package.json": null, "b/package.json": null },
    ),
  );
  const text = summary(r);
  assert.equal(
    text.match(/Check consumers of the removed manifest/g).length,
    1,
  );
  assert.ok(text.includes("a/package.json") && text.includes("b/package.json"));
  assert.equal(
    r.findings.filter((f) => f.rule === "manifest-removed").length,
    2,
  );
  assert.ok(r.findings.every((f) => !f.paths));
});

test("legacy print recovery preserves line numbers and rejects unrelated syntax", (t) => {
  const r = scan(
    fixture(
      t,
      {},
      {},
      {
        "legacy.py": 'print "first"\nprint "%s" % (\n    "second",\n)\n',
        "modern.py": 'print("ok")\n',
        "bad.py": 'print "legacy"\nif :\n',
        "future.py": 'from __future__ import print_function\nprint "bad"\n',
      },
    ),
  );
  assert.equal(r.verdict, "INCOMPLETE");
  assert.deepEqual(r.semantic.legacyPrint, [
    { file: "legacy.py", lines: [1, 2] },
  ]);
  assert.match(summary(r), /Python 2 print recovery/);
  assert.equal(r.semantic.skipped, 2);
});

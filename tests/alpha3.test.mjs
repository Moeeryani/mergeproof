import { pythonCommand } from "../skills/mergeproof/scripts/python.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { contractTest } from "../skills/mergeproof/scripts/generate.mjs";
function fixture(ctx, base, left, right, options = {}) {
  const f = repo();
  ctx.after(f.close);
  f.branches(base, left, right);
  const r = audit("feature", "main", { cwd: f.cwd, deep: true, ...options });
  return { r, f };
}
for (const [framework, header, route] of [
  [
    "fastapi",
    "from fastapi import APIRouter\nr = APIRouter()",
    (id, m) =>
      "@r." +
      m +
      '("/cart/{' +
      id +
      '}")\ndef ' +
      id +
      "(" +
      id +
      ": str): return 1",
  ],
  [
    "flask",
    "from flask import Flask\nr=Flask(__name__)",
    (id, m) =>
      '@r.route("/cart/<' +
      id +
      '>", methods=["' +
      m +
      '"])\ndef ' +
      id +
      "(" +
      id +
      '): return "ok"',
  ],
  [
    "express",
    'const r = require("express").Router()',
    (id, m) => "r." + m + '("/cart/:' + id + '", (req,res)=>res.end())',
  ],
]) {
  for (const same of [true, false])
    test(
      framework +
        " " +
        (same
          ? "equivalent GET routes collide"
          : "different methods stay separate"),
      (ctx) => {
        const name = framework === "express" ? "api.js" : "api.py";
        const data = (a, b) => ({
          [name]: [header, a, "", "", "middle=42", "", "", b, ""].join("\n"),
        });
        const { r } = fixture(
          ctx,
          data("", ""),
          data(route("item", "get"), ""),
          data("", route("other", same ? "get" : "post")),
        );
        assert.deepEqual(r.conflicts, []);
        assert.deepEqual(r.gaps, []);
        assert.deepEqual(
          r.findings
            .filter((x) => x.rule === "route-collision")
            .map((x) => x.framework),
          same ? [framework] : [],
        );
      },
    );
}
test("a missing migration parent is distinct from a split graph", (ctx) => {
  const m = (prev) =>
    "from django.db import migrations\nclass Migration(migrations.Migration):\n dependencies = [" +
    prev.map((x) => '("shop","' + x + '")').join(",") +
    "]";
  const { r } = fixture(
    ctx,
    {
      "shop/migrations/0001_base.py": m([]),
      "shop/migrations/0002_new.py": m(["0001_base"]),
    },
    { readme: "ok" },
    { "shop/migrations/0003_merge.py": m(["0002_new", "0002_absent"]) },
  );
  assert.equal(
    r.findings.find((f) => f.rule === "migration-parent").origin,
    "incoming",
  );
  assert.ok(!r.findings.some((f) => f.rule === "migration-leaves"));
});
test("trusted API compares three inputs and handles checker errors", (ctx) => {
  const checks = [
    {
      id: "credit",
      inputs: ["subtotal", "shipping", "credit"].map((name) => ({
        file: name + ".json",
        pointer: "/value",
      })),
      test: ([x, y, z]) => x + y <= z,
    },
  ];
  const { r, f } = fixture(
    ctx,
    {
      "subtotal.json": { value: 70 },
      "shipping.json": { value: 10 },
      "credit.json": { value: 100 },
    },
    { "subtotal.json": { value: 85 } },
    { "shipping.json": { value: 20 } },
    { checks },
  );
  assert.equal(r.verdict, "BLOCK");
  assert.equal(
    r.findings.find((x) => x.rule === "custom/credit").origin,
    "combined-only",
  );
  checks[0].test = () => {
    throw Error("private detail");
  };
  const bad = audit("feature", "main", { cwd: f.cwd, checks });
  assert.equal(bad.verdict, "INCOMPLETE");
  assert.doesNotMatch(JSON.stringify(bad), /private detail/);
});
test("standalone Node and Python limit tests fail before a repair and pass after", (ctx) => {
  const policy = {
    rules: [
      {
        id: "limit",
        op: "lte",
        left: { file: "cart.json", pointer: "/lines/0" },
        right: { file: "bank.json", pointer: "/limit" },
      },
    ],
  };
  const { r, f } = fixture(
    ctx,
    {
      ".mergeproof.json": policy,
      "cart.json": { lines: [100] },
      "bank.json": { limit: 108 },
    },
    { "cart.json": { lines: [106] } },
    { "bank.json": { limit: 102 } },
  );
  f.git("merge", "--no-edit", "feature");
  for (const file of ["check.mjs", "test_check.py"])
    writeFileSync(join(f.cwd, file), contractTest(r, file));
  function run(expected) {
    for (const [program, ...args] of [
      [process.execPath, "--test", "check.mjs"],
      [
        pythonCommand(),
        "-c",
        "import runpy; runpy.run_path('test_check.py')['test_mergeproof_limits']()",
      ],
    ]) {
      const p = spawnSync(program, args, {
        cwd: f.cwd,
        encoding: "utf8",
        env: { ...process.env, NODE_TEST_CONTEXT: undefined },
      });
      assert.equal(p.status, expected, p.stdout + p.stderr);
      if (expected) assert.match(p.stdout + p.stderr, /limit/);
    }
  }
  run(1);
  f.commit("fix", { "bank.json": { limit: 120 } });
  run(0);
  assert.throws(() => contractTest(r, "other.txt"));
});
test("a local JS parameter does not inherit a changed imported signature", (ctx) => {
  const { r } = fixture(
    ctx,
    { "api.js": "export function bill(x){}", "checkout.js": "" },
    { "api.js": "export function bill(x,y){}" },
    {
      "checkout.js":
        'import {bill} from "./api";\nfunction local(bill){ bill(1) }\nfunction remote(){ bill(1) }',
    },
  );
  assert.deepEqual(
    r.findings.filter((x) => x.rule === "call-arity").map((x) => x.line),
    [3],
  );
});

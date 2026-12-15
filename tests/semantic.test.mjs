import { symlinkSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html } from "../skills/mergeproof/scripts/report.mjs";
import { demo } from "../skills/mergeproof/scripts/demo.mjs";
import { sarif, risk, dot } from "../skills/mergeproof/scripts/outputs.mjs";
const cli = resolve("skills/mergeproof/scripts/cli.mjs");
const deep = (t) => audit("feature", "main", { cwd: t.cwd, deep: true });
test("checkout demo pinpoints a combined-only failure and validates repair", () => {
  const r = demo();
  assert.equal(r.demo.verified, true);
  assert.equal(risk(r).priority, "high");
  assert.deepEqual(r.semantic.rules[0].states, {
    base: "pass",
    target: "pass",
    source: "pass",
    candidate: "fail",
  });
  assert.equal(
    sarif(r).runs[0].results[0].locations[0].physicalLocation.region.startLine,
    2,
  );
  assert.match(dot(r), /"checkout.ts" -> "cart.ts"/);
  r.findings[0].message = "</script><img onerror=alert(1)>";
  assert.doesNotMatch(html(r), /<img/);
  assert.match(html(r), /sha256-/);
});
test("transitive TypeScript re-export and caller alias", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  t.branches(
    {
      "api.ts": "export function order(){return {price:1}}",
      "index.ts": 'export {order as buy} from "./api"',
      "view.ts": "",
    },
    { "api.ts": "export function order(){return {cost:1}}" },
    { "view.ts": 'import {buy as checkout} from "./index"; checkout().price' },
  );
  const r = deep(t);
  assert.equal(
    r.findings.find((f) => f.rule === "return-field")?.producer,
    "api.ts",
  );
  assert.ok(r.semantic.impacted.includes("index.ts"));
});
test("Python required arguments and dictionary shapes", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  t.branches(
    { "calc.py": 'def order(x=0): return {"price":x}', "shop.py": "" },
    { "calc.py": 'def order(x): return {"amount":x}' },
    { "shop.py": 'from calc import order as buy\nprint(buy()["price"])' },
  );
  const r = deep(t);
  assert.equal(r.semantic.skipped, 0);
  for (const rule of ["return-field", "call-arity"])
    assert.ok(r.findings.some((f) => f.rule === rule));
});
test("invalid syntax and dynamic values cannot prove a mismatch", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  t.branches(
    { "a.js": "const a=2,b=4;if(a>b)throw Error()" },
    { "bad.js": "export {" },
    { "a.js": "const a=f(),b=4;if(a>b)throw Error()" },
  );
  const r = deep(t);
  assert.equal(r.semantic.skipped, 1);
  assert.equal(r.semantic.rules[0].states.candidate, "unknown");
  assert.ok(!r.findings.some((f) => f.rule === "source-constraint"));
});
test("automatic refs, doctor, generated test goes red then green after a committed repair", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  t.branches(
    {
      "price.js": "export const price=1",
      "cap.js": "export const cap=4",
      "buy.js":
        'import {price} from "./price";import {cap} from "./cap";if(price>cap)throw Error()',
    },
    { "cap.js": "export const cap=2" },
    { "price.js": "export const price=3" },
  );
  t.git("switch", "feature");
  const run = (...args) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, ...args, "--json"], { cwd: t.cwd }),
    );
  assert.equal(run("doctor").target, "main");
  assert.equal(run().findings[0].origin, "combined-only");
  const file = join(t.cwd, "check.mjs");
  run("audit", "--generate-tests", file);
  assert.match(readFileSync(file, "utf8"), /source-constraint/);
  t.commit("commit regression", {});
  const check = () =>
    spawnSync(process.execPath, ["--test", file], {
      cwd: t.cwd,
      env: {
        ...process.env,
        NODE_TEST_CONTEXT: undefined,
        MERGEPROOF_BIN: cli,
      },
      encoding: "utf8",
    });
  assert.match(check().stdout, /source-constraint at buy.js/);
  t.commit("repair", { "price.js": "export const price=2" });
  const result = check();
  assert.equal(result.status, 0, result.stdout);
});
test("cross-language wire names and scoped SQL column changes stay advisory", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  t.branches(
    { "api.go": 'type User struct {\n Name string `json:"name"`\n}' },
    {
      "api.go": 'type User struct {\n Name string `json:"display"`\n}',
      "drop.sql": "ALTER TABLE users DROP COLUMN name;",
    },
    {
      "view.php": "<?php echo $user['name'];",
      "query.sql": "SELECT name FROM users;",
      "safe.sql": "SELECT name FROM products;",
    },
  );
  const r = deep(t);
  assert.deepEqual(r.findings.map((f) => f.file).sort(), [
    "query.sql",
    "view.php",
  ]);
  assert.ok(
    r.findings.every((f) => f.level === "review" && f.confidence === "low"),
  );
});
test("large-tree import prefilter includes JavaScript and Python consumers", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  const base = {};
  for (const ext of ["js", "py"])
    for (let i = 0; i < 550; i++) base["f" + i + "." + ext] = "";
  Object.assign(base, {
    "x.js": "export const x=1",
    "y.js": "export const y=5",
    "z.js": 'import {x} from "./x";import {y} from "./y";if(x>y)throw Error()',
    "one.py": "x=1",
    "two.py": "y=5",
    "z.py": "from one import x\nfrom two import y\nassert x<=y",
  });
  t.branches(
    base,
    { "x.js": "export const x=3", "one.py": "x=3" },
    { "y.js": "export const y=2", "two.py": "y=2" },
  );
  const r = deep(t);
  assert.equal(r.semantic.importerPrefilter, true);
  assert.deepEqual(
    r.findings
      .filter((f) => f.rule === "source-constraint")
      .map((f) => f.file)
      .sort(),
    ["z.js", "z.py"],
  );
  assert.deepEqual(r.gaps, []);
});
test(
  "unchanged symlink resolves a different constant in each Git snapshot",
  { skip: process.platform === "win32" },
  (ctx) => {
    const t = repo();
    ctx.after(t.close);
    symlinkSync("actual.js", join(t.cwd, "alias.js"));
    t.branches(
      {
        "actual.js": "export const price=1",
        "cap.js": "export const cap=4",
        "buy.js":
          'import {price} from "./alias";import {cap} from "./cap";if(price>cap)throw Error()',
      },
      { "cap.js": "export const cap=2" },
      { "actual.js": "export const price=3" },
    );
    const r = deep(t);
    assert.ok(
      r.findings.some(
        (f) => f.rule === "source-constraint" && f.origin === "combined-only",
      ),
    );
  },
);

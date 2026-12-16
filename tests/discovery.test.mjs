import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, symlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html, annotations } from "../skills/mergeproof/scripts/report.mjs";
const cli = fileURLToPath(
  new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
);
function fixture(t, base, target, source) {
  const f = repo();
  t.after(f.close);
  f.branches(base, target, source);
  return {
    ...f,
    scan: (opts) =>
      audit("feature", "main", { cwd: f.cwd, deep: true, ...opts }),
  };
}
const checkout = (t, extra = {}, n = 102) =>
  fixture(
    t,
    { "a.json": { charge: 100 }, "b.json": { limit: 108 }, ...extra },
    { "a.json": { charge: 106 } },
    { "b.json": { limit: n } },
  );
test("automatic inference, stable IDs, export and no automatic blocking", (t) => {
  const f = checkout(t);
  const r = f.scan();
  assert.equal(r.verdict, "REVIEW");
  const [p] = r.discovery.suggestions;
  assert.equal(p.status, "combined-only");
  assert.deepEqual(p.states, {
    base: "pass",
    target: "pass",
    source: "pass",
    candidate: "mismatch",
  });
  assert.match(html(r), /combined-only/);
  const run = (file) =>
    spawnSync(
      process.execPath,
      [cli, "audit", "feature", "main", "--suggest", file],
      { cwd: f.cwd, encoding: "utf8" },
    );
  assert.equal(run(".mergeproof.json").status, 3);
  assert.equal(run("suggestions.json").status, 0);
  const policy = JSON.parse(readFileSync(f.cwd + "/suggestions.json"));
  assert.equal(policy.rules[0].id, p.id);
  assert.equal(run("suggestions.json").status, 3);
  const approved = checkout(t, { ".mergeproof.json": policy }).scan();
  assert.equal(approved.verdict, "BLOCK");
  assert.equal(approved.discovery.suggestions.length, 0);
});
test("safe merge, unrelated values and unsupported baseline produce no warnings", (t) => {
  const r = checkout(t, {}, 107).scan();
  assert.equal(r.discovery.suggestions[0].status, "consistent");
  assert.equal(r.findings.length, 0);
  assert.equal(
    fixture(
      t,
      { "x.json": { amount: 100, maxAmount: 10, id: 10, other: 10 } },
      {},
      { "x.json": { amount: 120, maxAmount: 10, id: 10, other: 8 } },
    ).scan().discovery.suggestions.length,
    0,
  );
});
test("nested allowed sets, subsets and missing endpoint", (t) => {
  const r = fixture(
    t,
    {
      "buyer.json": { "a/b": { currency: "USD", requiredScopes: ["read"] } },
      "api.json": {
        supportedCurrencies: ["USD", "EUR"],
        scopes: ["read", "write"],
      },
    },
    { "buyer.json": { "a/b": { currency: "EUR", requiredScopes: ["write"] } } },
    { "api.json": { supportedCurrencies: ["USD"], scopes: ["read"] } },
  ).scan();
  assert.deepEqual(r.discovery.suggestions.map((p) => p.op).sort(), [
    "contains",
    "subset",
  ]);
  assert.ok(r.discovery.suggestions.every((p) => p.status === "combined-only"));
  assert.ok(JSON.stringify(r.discovery).includes("a~1b"));
  const missing = fixture(
    t,
    { "c.json": { min: 0, max: 20, default: 15 } },
    {},
    { "c.json": { min: 0, default: 15 } },
  ).scan();
  assert.ok(
    missing.discovery.suggestions.some((p) => p.states.candidate === "missing"),
  );
});
test("nested package drift and committed markers are actionable", (t) => {
  const r = fixture(
    t,
    {
      "app/package.json": { version: "1" },
      "app/package-lock.json": { version: "1" },
      "package.json": {},
    },
    {},
    {
      "app/package.json": { version: "2" },
      "package.json": '{\n<<<<<<< HEAD\n"a":1\n=======\n"a":2\n>>>>>>> main\n}',
    },
  ).scan();
  assert.equal(r.verdict, "BLOCK");
  assert.equal(r.discovery.suggestions[0].status, "incoming");
  assert.ok(
    r.findings.some((f) => f.rule === "committed-conflict" && f.line === 2),
  );
});
test("YAML path references detect drift when only the external file changes", (t) => {
  const api =
    'openapi: 3.0.0\npaths:\n  /pay:\n    post:\n      requestBody:\n        content:\n          application/json:\n            schema:\n              $ref: "./models.yml#/Order"\n';
  const r = fixture(
    t,
    { "openapi.yaml": api, "models.yml": "Order: {type: object}\n" },
    {},
    { "models.yml": "Order: {type: object, required: [currency]}\n" },
  ).scan();
  assert.ok(
    r.findings.some(
      (f) => f.rule === "required-field" && f.message.includes("currency"),
    ),
  );
  assert.equal(r.gaps.length, 0);
});
test("remote references and malformed YAML report gaps", (t) => {
  const r = fixture(
    t,
    {
      "openapi.yml":
        'components: {schemas: {Order: {$ref: "https://example.invalid/test"}}}',
    },
    {},
    { "openapi.yml": "invalid: [" },
  ).scan();
  assert.equal(r.verdict, "INCOMPLETE");
  assert.equal(r.gaps.length, 2);
});
test("named TypeScript consumer and escaped local annotations", (t) => {
  const r = fixture(
    t,
    {
      "types.ts": "export interface Customer {}",
      "a,bad.ts": 'import type { Customer as User } from "./types"',
    },
    {},
    { "types.ts": "export interface Buyer {}" },
  ).scan();
  assert.ok(r.findings.some((f) => f.rule === "typed-consumer"));
  r.findings[0].file = "a,\n::bad.ts";
  assert.match(annotations(r), /%2C%0A%3A%3A/);
});
test(
  "optional Docker probe reproduces a failure across clean parents",
  { skip: process.env.MERGEPROOF_DOCKER !== "1" },
  (t) => {
    const f = checkout(t, {
      "test.cjs":
        'require("node:assert")(require("./a.json").charge<=require("./b.json").limit)',
    });
    assert.equal(f.scan().runtime, undefined);
    assert.throws(() => f.scan({ check: "../test.cjs" }));
    const r = f.scan({ check: "test.cjs" });
    assert.equal(r.runtime.classification,"integration");
    assert.deepEqual(r.runtime.states, {
      base:"pass",
      target: "pass",
      source: "pass",
      candidate: "fail",
    });
    assert.equal(r.verdict, "BLOCK");
  },
);
test("history learns unfamiliar field names only after repeated matching changes", (t) => {
  const f = repo();
  t.after(f.close);
  for (const n of ["red", "amber", "green"])
    f.commit(n, { "x.json": { phase: n }, "y.json": { badge: n } });
  f.git("switch", "-qc", "feature");
  f.commit("drift", { "x.json": { phase: "purple" } });
  const r = audit("feature", "main", { cwd: f.cwd, discover: true });
  assert.equal(r.discovery.suggestions[0].evidence.length, 3);
  assert.equal(r.discovery.suggestions[0].status, "incoming");
  assert.ok(!JSON.stringify(r).includes("purple"));
  const one = fixture(
    t,
    { "x.json": { phase: "green" }, "y.json": { badge: "green" } },
    {},
    { "x.json": { phase: "purple" } },
  ).scan();
  assert.equal(one.discovery.suggestions.length, 0);
});
test("a new consumer can depend on an export lost on the target", (t) => {
  const r = fixture(
    t,
    { "types.ts": "export interface Cart {}" },
    { "types.ts": "export type Basket = {}" },
    { "page.ts": 'import type { Cart } from "./types"' },
  ).scan();
  assert.ok(r.findings.some((f) => f.rule === "typed-consumer"));
});
test("ordinary audit stays opt-in, and discovery never writes a policy", (t) => {
  const f = checkout(t);
  assert.equal(f.scan({ deep: false }).discovery, undefined);
  assert.equal(
    f.scan({ deep: false, discover: true }).discovery.suggestions.length,
    1,
  );
  assert.equal(f.git("status", "--porcelain"), "");
});
test("CLI runs against bare histories and uses the same candidate", (t) => {
  const f = checkout(t);
  const a = f.scan();
  f.git("clone", "--bare", ".", "copy.git");
  const b = audit("feature", "main", { cwd: f.cwd + "/copy.git", deep: true });
  assert.equal(a.tree, b.tree);
  assert.deepEqual(a.discovery, b.discovery);
});
test("branches independently assign an existing product SKU", (t) => {
  const a = "products/a.json",
    b = "products/b.json";
  for (const [sku, n] of [
    ["x", 1],
    ["z", 0],
  ]) {
    const r = fixture(
      t,
      { [a]: { sku: "red" }, [b]: { sku: "blue" } },
      { [a]: { sku: "x" } },
      { [b]: { sku } },
    ).scan();
    assert.equal(
      r.findings.filter(
        (f) => f.rule === "identifier-collision" && f.field === "sku",
      ).length,
      n,
    );
  }
});
test("a duplicate already in one parent is not a combined-only finding", (t) => {
  const r = fixture(
    t,
    { "p/a.json": { slug: "old" }, "p/b.json": { slug: "new" } },
    { "p/a.json": { slug: "new" } },
    { "p/b.json": { slug: "new", active: true } },
  ).scan();
  assert.ok(!r.findings.some((f) => f.rule === "identifier-collision"));
});
test("YAML and JSON use the same reviewed rule", (t) => {
  const data = { "cart.yml": "charge: 95", "shop.json": { limit: 100 } };
  const f = fixture(
    t,
    data,
    { "cart.yml": "charge: 99" },
    { "shop.json": { limit: 97 } },
  );
  const r = f.scan();
  assert.equal(r.discovery.suggestions[0].status, "combined-only");
  const { left, right, op, id } = r.discovery.suggestions[0];
  const policy = { rules: [{ left, right, op, id }] };
  assert.equal(
    fixture(
      t,
      { ...data, ".mergeproof.json": policy },
      { "cart.yml": "charge: 99" },
      { "shop.json": { limit: 97 } },
    ).scan().verdict,
    "BLOCK",
  );
});
test("reordered records stay attached to stable keys, including enforced rules", (t) => {
  const file = "catalog.json",
    a = { id: "XL", min: 1, max: 4, default: 2 },
    b = { id: "S", min: 6, max: 10, default: 7 };
  const base = { [file]: [a, b] };
  const incoming = { [file]: [b, { ...a, default: 5 }] };
  const r = fixture(t, base, {}, incoming).scan();
  const broken = r.discovery.suggestions.filter((x) => x.status === "incoming");
  assert.equal(broken.length, 1);
  const { id, left, right, op } = broken[0];
  assert.equal(left.selectors[0].value, "XL");
  const approved = {
    ...base,
    ".mergeproof.json": { rules: [{ id, left, right, op }] },
  };
  assert.equal(fixture(t, approved, {}, incoming).scan().verdict, "BLOCK");
  assert.equal(
    fixture(t, approved, {}, { [file]: [b, a] }).scan().verdict,
    "REVIEW",
  );
  assert.equal(
    fixture(t, approved, {}, { [file]: [b, b] }).scan().probes[0].states
      .candidate,
    "missing",
  );
});
test("detect a graph split across different migration numbers, allow resolved forks", (t) => {
  const py = (...parents) =>
    "class Migration(migrations.Migration):\n    dependencies = [" +
    parents.map((p) => "('sales', '" + p + "')").join(", ") +
    "]\n    operations = []\n";
  const file = (x) => "orders/migrations/" + x + ".py";
  const base = { [file("0001_start")]: py() },
    a = { [file("0002_one")]: py("0001_start") },
    b = { [file("0003_two")]: py("0001_start") };
  const f = fixture(t, base, a, b),
    r = f.scan();
  const warning = r.findings.find((x) => x.rule === "migration-leaves");
  assert.deepEqual(warning.leaves.candidate, ["0002_one", "0003_two"]);
  f.git("merge", "--no-edit", "feature");
  f.commit("resolve", { [file("0004_merge")]: py("0002_one", "0003_two") });
  assert.equal(audit("HEAD", "HEAD^", { cwd: f.cwd }).findings.length, 0);
});
test("scan reaches the last consumer in a 1600-script tree", (t) => {
  const scripts = Object.fromEntries(
    Array.from({ length: 1600 }, (_, i) => [
      "app/m" + i + ".ts",
      "export const x=1",
    ]),
  );
  const r = fixture(
    t,
    {
      ...scripts,
      "z.ts": 'import { Cart } from "./types"',
      "types.ts": "export interface Cart {}",
    },
    {},
    { "types.ts": "export interface Invoice {}" },
  ).scan();
  assert.ok(
    r.findings.some((f) => f.rule === "typed-consumer" && f.file === "z.ts"),
  );
  assert.deepEqual(r.importScan, { total: 1602, relevant: 2, loaded: 2 });
  assert.equal(r.gaps.length, 0);
});
test(
  "read tracked symlink targets only within the snapshot",
  { skip: process.platform === "win32" },
  (t) => {
    const f = fixture(
      t,
      { "dir/item.json": { value: "x" }, "package.json": { name: "p" } },
      {},
      {},
    );
    f.git("switch", "feature");
    symlinkSync("../package.json", f.cwd + "/dir/package.json");
    f.commit("link", {});
    assert.equal(f.scan().gaps.length, 0);
    symlinkSync("../../../outside", f.cwd + "/dir/outside.json");
    f.commit("unresolved", {});
    assert.ok(f.scan().gaps.some((x) => x.includes("Unresolved Git link")));
  },
);
test("review drafts keep hostile filenames inside a code block and never overwrite", (t) => {
  const hostile = process.platform === "win32" ? "p/y # @team.json" : "p/y\n# @team.json";
  const f = fixture(
    t,
    { "p/x.json": { sku: "a" }, [hostile]: { sku: "b" } },
    { "p/x.json": { sku: "X" } },
    { [hostile]: { sku: "X" } },
  );
  const run = () =>
    spawnSync(
      process.execPath,
      [cli, "audit", "feature", "main", "--deep", "--draft", "review.md"],
      { cwd: f.cwd },
    );
  assert.equal(run().status, 0);
  const text = readFileSync(f.cwd + "/review.md", "utf8");
  assert.match(text, /identifier-collision/);
  assert.doesNotMatch(text, /\n# |@team/);
  assert.equal(run().status, 3);
});

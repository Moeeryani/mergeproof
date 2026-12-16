import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import {
  ops,
  comparison,
  property,
} from "../skills/mergeproof/scripts/business.mjs";
import { html, summary } from "../skills/mergeproof/scripts/report.mjs";

const scripts = fileURLToPath(
  new URL("../skills/mergeproof/scripts/", import.meta.url),
);
const run = (cwd, script, ...args) =>
  spawnSync(process.execPath, [join(scripts, script + ".mjs"), ...args], {
    cwd,
    encoding: "utf8",
  });
const range = (min, max) => ({ min, max });
const order = (quantity) => ({
  unitPriceMinor: 25,
  quantity,
  currency: "USD",
  taxBps: 1000,
});
const policy = (limitMinor) => ({
  limitMinor,
  currency: "USD",
  rounding: "half-even",
});
const mass = (value) => ({ value, unit: "g" });
const schema = (nullable) => ({ type: "integer", min: 1, max: 10, nullable });

// Independent examples: each row gives the two originals, then the target
// consumer and incoming provider. Only their combination should fail.
const scenarios = [
  [
    "rangeSubset",
    "offeredRange",
    "acceptedRange",
    range(3, 5),
    range(0, 9),
    range(3, 9),
    range(0, 5),
  ],
  [
    "overlaps",
    "clientRange",
    "serverRange",
    range(3, 6),
    range(4, 9),
    range(1, 4),
    range(6, 9),
  ],
  [
    "dateLte",
    "startDate",
    "endDate",
    "2024-02-25",
    "2024-03-01",
    "2024-02-29",
    "2024-02-28",
  ],
  [
    "transition",
    "transition",
    "allowedTransitions",
    { from: "open", to: "hold" },
    { open: ["hold", "paid"] },
    { from: "open", to: "paid" },
    { open: ["hold"] },
  ],
  [
    "authorized",
    "accessRequest",
    "permissions",
    { role: "staff", action: "read" },
    { staff: ["read", "edit"] },
    { role: "staff", action: "edit" },
    { staff: ["read"] },
  ],
  ["implies", "featureEnabled", "featureAvailable", false, true, true, false],
  [
    "requiredIf",
    "valueRequired",
    "configuredValue",
    false,
    "private-record-value",
    true,
    null,
  ],
  [
    "defaultFor",
    "defaultValue",
    "valueSchema",
    3,
    schema(true),
    null,
    schema(false),
  ],
  [
    "quantityLte",
    "requestedQuantity",
    "quantityLimit",
    mass(500),
    { value: 2, unit: "kg" },
    mass(1001),
    { value: 1, unit: "kg" },
  ],
  [
    "totalLte",
    "order",
    "paymentPolicy",
    order(1),
    policy(55),
    order(2),
    policy(54),
  ],
];
function fixture(t, declared) {
  const f = repo();
  t.after(f.close);
  const data = (key, idx) =>
    Object.fromEntries(scenarios.map((row) => [row[key], row[idx]]));
  const rules = scenarios.map(([op, x, y]) => ({
    id: op,
    op,
    left: { file: "client.json", pointer: "/" + x },
    right: { file: "service.yaml", pointer: "/" + y },
  }));
  const base = { "client.json": data(1, 3), "service.yaml": data(2, 4) };
  if (declared) base[".mergeproof.json"] = { rules };
  f.branches(
    base,
    { "client.json": data(1, 5) },
    { "service.yaml": data(2, 6) },
  );
  const scan = (opts = {}) =>
    audit("feature", "main", {
      cwd: f.cwd,
      discover: true,
      evidence: true,
      ...opts,
    });
  return {
    ...f,
    rules,
    scan,
    repair: () => {
      f.git("switch", "feature");
      f.commit("restore compatible provider", {
        "service.yaml": base["service.yaml"],
      });
    },
  };
}

for (const declared of [false, true])
  test(
    (declared ? "declared" : "inferred") +
      " business rules compare four Git trees, deduplicate and verify repair",
    (t) => {
      const f = fixture(t, declared),
        r = f.scan();
      assert.equal(r.verdict, declared ? "BLOCK" : "REVIEW");
      const findings = r.findings;
      assert.equal(findings.length, scenarios.length);
      assert.equal(
        r.discovery.suggestions.filter((p) => p.status !== "consistent").length,
        declared ? 0 : scenarios.length,
      );
      assert.deepEqual(
        findings.map((x) => x.rule).sort(),
        scenarios.map(([op]) => (declared ? op : "inferred-" + op)).sort(),
      );
      for (const finding of findings)
        assert.deepEqual(finding.states, {
          base: "pass",
          target: "pass",
          source: "pass",
          candidate: "mismatch",
        });
      for (const signal of r.decision.signals) {
        assert.equal(signal.evidence, declared ? "E3" : "E2");
        assert.equal(signal.attribution, "merge-induced");
      }
      assert.equal(r.properties, undefined);
      assert(!JSON.stringify(r).includes("private-record-value"));
      const withExamples = f.scan({ counterexamples: true });
      assert.deepEqual(withExamples.decision, r.decision);
      const p = withExamples.properties.find((x) => x.op === "rangeSubset");
      assert.equal(p.witness, 6);
      for (const [op, value] of [
        ["quantityLte", 1001],
        ["totalLte", 2],
      ]) {
        const row = withExamples.properties.find((x) => x.op === op);
        assert.equal(row.witness, value);
        assert.equal(row.accepted[1], value - 1);
      }
      assert.match(summary(withExamples), /6 outside \[0, 5\]/);
      assert.match(html(withExamples), /Candidate integer properties/);
      assert.match(html(withExamples), /<td>6<\/td>/);
      f.repair();
      const fixed = f.scan({ counterexamples: true });
      assert.equal(fixed.verdict, "PASS");
      assert.equal(
        fixed.properties.find((x) => x.op === "rangeSubset").witness,
        null,
      );
    },
  );

test("CLI exports promotable structured rules and keeps private values opt-in", (t) => {
  const f = fixture(t, false);
  const proc = run(
    f.cwd,
    "cli",
    "audit",
    "feature",
    "main",
    "--counterexamples",
    "--suggest",
    "draft.json",
    "--json",
  );
  assert.equal(proc.status, 0, proc.stderr);
  const { rules } = JSON.parse(readFileSync(join(f.cwd, "draft.json")));
  for (const expected of f.rules) {
    const found = rules.find((p) => p.op === expected.op);
    assert.deepEqual({ ...found, id: expected.id }, expected);
  }
  assert.equal(
    JSON.parse(proc.stdout).properties.find((p) => p.op === "rangeSubset")
      .witness,
    6,
  );
  f.commit("approve", { ".mergeproof.json": { rules } });
  assert.equal(f.scan().verdict, "BLOCK");
});

test("unrelated coincident records and invalid baselines don't become contracts", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches(
    {
      "a.json": { x: range(1, 5), offeredRange: range(5, 1) },
      "b.json": { y: range(1, 5), acceptedRange: range(1, 5) },
    },
    { "a.json": { x: range(1, 9), offeredRange: range(1, 5) } },
    { "b.json": { y: range(1, 3), acceptedRange: range(1, 3) } },
  );
  const r = audit("feature", "main", {
    cwd: f.cwd,
    counterexamples: true,
    evidence: true,
  });
  assert.equal(r.verdict, "PASS");
  assert(!r.discovery.suggestions.some((p) => p.op === "rangeSubset"));
});

test("conditional requirement distinguishes null, absence, false and zero", () => {
  assert.equal(comparison("requiredIf", false, undefined), "pass");
  assert.equal(comparison("requiredIf", true, undefined), "missing");
  assert.equal(comparison("requiredIf", undefined, "x"), "missing");
  for (const value of [false, 0, ""]) assert(ops.requiredIf(true, value));
  assert(!ops.requiredIf(true, null));
  assert(!ops.requiredIf("false", true));
  assert(!ops.implies(false, "false"));
  assert(!ops.authorized({ role: "constructor", action: "read" }, {}));
  assert(!ops.transition({ from: "open", to: "closed" }, { open: "closed" }));
});

test("configuration defaults enforce type, bounds, enum and explicit nullability", () => {
  assert(ops.defaultFor(10, schema(false)));
  assert(ops.defaultFor(null, schema(true)));
  assert(!ops.defaultFor(0, schema(true)));
  assert(!ops.defaultFor("3", schema(true)));
  assert(!ops.defaultFor(3.5, schema(true)));
  assert(!ops.defaultFor(3, { ...schema(true), enum: [4, 5] }));
  assert(!ops.defaultFor(null, { ...schema(true), min: 12 }));
  assert(!ops.defaultFor(null, { nullable: "true", type: "integer" }));
});

test("calendar and dimensional boundaries are strict", () => {
  assert(ops.dateLte("2000-02-29", "2000-02-29"));
  for (const date of [
    "1900-02-29",
    "2024-04-31",
    "12/01/2024",
    "2024-02-28T00:00:00Z",
  ])
    assert(!ops.dateLte(date, "2026-01-01"));
  assert(
    ops.quantityLte({ value: 1, unit: "h" }, { value: 3600000, unit: "ms" }),
  );
  assert(!ops.quantityLte({ value: 1, unit: "s" }, { value: 999, unit: "ms" }));
  for (const unit of ["mm", "oz", "constructor"])
    assert(!ops.quantityLte(mass(1), { value: 5, unit }));
  assert(!ops.quantityLte(mass(-1), mass(0)));
  assert(ops.overlaps(range(-1, 0), range(0, 2)));
  assert(!ops.overlaps(range(2, 0), range(0, 2)));
});

test("integer money correctly rounds ties, discounts before tax and fails closed on currency", () => {
  const check = (a, limit, rounding) =>
    ops.totalLte(a, { ...policy(limit), rounding });
  assert(!check(order(1), 27, "half-even")); // 27.5 -> 28
  assert(check(order(3), 82, "half-even")); // 82.5 -> 82
  assert(!check(order(3), 82, "half-up"));
  assert(check(order(3), 82, "down"));
  assert(!check(order(3), 82, "up"));
  assert(check(order(2), 55, "up"));
  assert(check({ ...order(2), discountBps: 1000 }, 49, "down")); // 49.5
  assert(!check({ ...order(2), discountBps: 1000 }, 49, "half-up"));
  assert(
    check({ ...order(Number.MAX_SAFE_INTEGER), discountBps: 10000 }, 0, "up"),
  );
  for (const patch of [
    { quantity: 1.5 },
    { taxBps: -1 },
    { currency: "EUR" },
    { discountBps: 10001 },
    { quantity: 2 ** 53 },
  ])
    assert(!check({ ...order(1), ...patch }, 100, "down"));
  assert(!check(order(1), 100, "floor"));
});

test("boundary solver agrees with exhaustive enumeration over all small closed intervals", () => {
  const domains = [];
  for (let min = -5; min <= 5; min++)
    for (let max = min; max <= 5; max++) domains.push(range(min, max));
  for (const a of domains)
    for (const b of domains) {
      const failures = [];
      for (let x = a.min; x <= a.max; x++)
        if (x < b.min || x > b.max) failures.push(x);
      const r = { properties: [] };
      property(r, "x", "rangeSubset", a, b);
      const { witness } = r.properties[0];
      assert.equal(ops.rangeSubset(a, b), failures.length === 0);
      assert(failures.length ? failures.includes(witness) : witness === null);
    }
  const r = { properties: [] };
  property(r, "zero", "rangeSubset", range(-1, 0), range(-5, -1));
  assert.equal(r.properties[0].witness, 0);
  property(r, "unsafe", "lte", 2 ** 53, 1);
  assert.equal(r.properties.length, 1);
});

test("counterexamples from source guards require explicit opt-in", () => {
  const proc = run(process.cwd(), "cli", "demo", "--counterexamples", "--json");
  assert.equal(proc.status, 0, proc.stderr);
  const [p] = JSON.parse(proc.stdout).properties;
  assert.equal(p.witness, 106);
  assert.equal(p.accepted[1], 102);
  assert.throws(() => audit("x", "y", { counterexamples: "false" }), /boolean/);
});

test("adapter rejects empty and malformed domains without starting any solver", (t) => {
  const f = repo();
  t.after(f.close);
  for (const properties of [
    [],
    [{ offered: [1, 0], accepted: [0, 1] }],
    [{ offered: [true, 5], accepted: [0, 1] }],
  ]) {
    writeFileSync(join(f.cwd, "audit.json"), JSON.stringify({ properties }));
    const proc = run(f.cwd, "properties", "z3", "audit.json");
    assert.equal(proc.status, 3);
    assert.match(proc.stderr, /Expected/);
  }
});

for (const backend of ["fast-check", "hypothesis", "z3"])
  test(
    backend + " independently checks failing and repaired intervals",
    { skip: process.env.MERGEPROOF_PROPERTIES !== "1" },
    (t) => {
      const f = fixture(t, true);
      const check = (r, status) => {
        writeFileSync(join(f.cwd, "audit.json"), JSON.stringify(r));
        const proc = run(f.cwd, "properties", backend, "audit.json");
        assert.equal(proc.status, status, proc.stderr);
        return JSON.parse(proc.stdout).results.find(
          (p) => p.id === "rangeSubset",
        ).witness;
      };
      const broken = f.scan({ counterexamples: true });
      broken.properties.find((p) => p.id === "rangeSubset").witness = null;
      const x = check(broken, 1);
      assert(x >= 6 && x <= 9);
      f.repair();
      assert.equal(check(f.scan({ counterexamples: true }), 0), null);
    },
  );

test("quantity search respects ties, huge requests and mismatched units", () => {
  const result = { properties: [] };
  property(result, "x", "totalLte", order(Number.MAX_SAFE_INTEGER), policy(82));
  property(result, "y", "quantityLte", mass(Number.MAX_SAFE_INTEGER), {
    value: 1,
    unit: "kg",
  });
  property(
    result,
    "z",
    "totalLte",
    { ...order(1), currency: "GBP" },
    policy(5),
  );
  property(result, "w", "quantityLte", mass(1), { value: 100, unit: "s" });
  assert.deepEqual(
    result.properties.map((p) => p.witness),
    [4, 1001],
  );
});

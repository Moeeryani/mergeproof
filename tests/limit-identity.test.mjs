import test from "node:test";
import assert from "node:assert/strict";
import { audit, evaluate, scan } from "../skills/mergeproof/scripts/audit.mjs";
import { repo } from "../benchmark/fixtures.mjs";

function inventory(t, sku, stockSku, options = {}) {
  const f = repo();
  t.after(f.close);
  const order = (quantity, key) => ({ "order.json": { sku: key, quantity } });
  const stock = (stock, key) => ({ "warehouse/stock.json": { sku: key, stock } });
  const base = { ...order(4, sku), ...stock(12, stockSku) };
  if (options.rule) base[".mergeproof.json"] = { rules: [options.rule] };
  f.branches(base, order(10, sku), stock(8, options.next ?? stockSku));
  return f;
}

const review = (f) => audit("feature", "main", { cwd: f.cwd, deep: true, evidence: true });
const limits = (r) => r.findings.filter((x) => x.rule === "inferred-lte");

test("different stable SKUs do not create an inferred constraint or strict block", async (t) => {
  const f = inventory(t, "part-a", "part-b");
  const r = review(f);
  assert.equal(r.decision.coverage.complete, true);
  assert.equal(evaluate(r, { blockOnReview: true }).verdict, "PASS");
  assert.deepEqual(r.discovery.suggestions, []);
  assert.deepEqual(limits(r), []);
  const result = await scan("feature", "main", { cwd: f.cwd });
  assert.equal(result.verdict, "PASS");
  assert.deepEqual(limits(result), []);
});

test("quantity and stock stay linked through missing or ambiguous identity", (t) => {
  for (const [a, b] of [
    ["item", "item"], ["item", undefined], [null, "item"], [" ", "item"],
    ["item", "ITEM"], ["item ", "item"], [1, "other"], [false, "item"], ["001", "1"],
  ]) {
    const r = review(inventory(t, a, b));
    assert.equal(limits(r).length, 1, JSON.stringify([a, b]));
    assert.equal(r.verdict, "REVIEW");
  }
});

test("changing identity on either side of a merge retains the warning", (t) => {
  for (const [before, after] of [["b", "a"], ["a", "b"], ["b", "c"]]) {
    const f = inventory(t, "a", before, { next: after });
    for (const [source, target] of [["feature", "main"], ["main", "feature"]]) {
      const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true });
      assert.equal(limits(r).length, 1);
    }
  }
});

test("a declared relation across SKUs still blocks", (t) => {
  const rule = {
    id: "substitute", op: "lte",
    left: { file: "order.json", pointer: "/quantity" },
    right: { file: "warehouse/stock.json", pointer: "/stock" },
  };
  const r = review(inventory(t, "blue", "red", { rule }));
  assert.equal(r.verdict, "BLOCK");
  assert.equal(r.decision.signals.find((s) => s.rule === rule.id).evidence, "E3");
  assert.deepEqual(r.discovery.suggestions, []);
});

test("a prior SKU suppression does not suppress another item's warning", (t) => {
  const r = review(inventory(t, "private-A", "private-A"));
  const suppress = [r.decision.signals[0].fingerprint];
  assert.equal(evaluate(r, { suppress }).verdict, "PASS");
  const other = review(inventory(t, "private-B", "private-B"));
  assert.equal(evaluate(other, { suppress }).verdict, "REVIEW");
  assert(!JSON.stringify(other.discovery).includes("private-B"));
  assert(!JSON.stringify(other.findings).includes("private-B"));
});

test("nested service changes invalidate suppressions across JSON and YAML", (t) => {
  const f = repo();
  t.after(f.close);
  const client = (page_size) => ({
    "request.json": { "a/b~c": { page_size, service: "catalog" } },
  });
  const server = (cap, service) => ({
    "limits.yml": `two:\n  service: ${service}\n  max-page-size: ${cap}\n`,
  });
  f.branches({ ...client(2), ...server(12, "billing") }, client(10), server(7, "billing"));
  const r = review(f);
  assert.equal(limits(r).length, 1);
  const [p] = r.discovery.suggestions;
  assert.equal(p.left.pointer, "/a~1b~0c/page_size");
  assert.equal(p.right.pointer, "/two/max-page-size");
  const suppress = [r.decision.signals[0].fingerprint];
  f.git("switch", "-q", "feature");
  f.commit("Change provider", server(7, "catalog"));
  assert.equal(evaluate(review(f), { suppress }).verdict, "REVIEW");
});

test("SKU filtering follows anchored records after reordering", (t) => {
  const f = repo();
  t.after(f.close);
  const left = (quantity) => ({ "cart.json": [{ sku: "new", quantity }] });
  const a = { sku: "new", stock: 12 }, b = { sku: "old", stock: 13 };
  f.branches({ ...left(2), "shop.json": [a, b] }, left(10), {
    "shop.json": [{ ...b, stock: 5 }, { ...a, stock: 6 }],
  });
  const r = review(f);
  assert.equal(limits(r).length, 1);
  assert.equal(r.discovery.suggestions[0].right.selectors[0].value, "new");
});

test("a caller and its provider can have different service names", (t) => {
  const f = repo();
  t.after(f.close);
  const client = (pageSize) => ({
    "client.json": { service: "portal", pageSize },
  });
  const server = (maxPageSize) => ({
    "server.json": { service: "search", maxPageSize },
  });
  f.branches({
    ...client(2), ...server(10),
    "request.js": 'import client from "./client.json";\nfetch("/search?take=" + client.pageSize);\n',
    "search.js": 'import server from "./server.json";\nexport const valid = (take) => take <= server.maxPageSize;\n',
  }, client(9), server(5));
  const r = review(f);
  assert.equal(limits(r).length, 1);
  assert.equal(r.verdict, "REVIEW");
});

test("distinct SKUs never hide a missing stock field", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches({
    "order.json": { sku: "sku-A", quantity: 1 },
    "shop.json": { sku: "sku-B", stock: 8 },
  }, {}, { "shop.json": { sku: "sku-B" } });
  assert.equal(limits(review(f))[0].states.candidate, "missing");
});

test("long and structured identities invalidate stale suppressions without excluding SKUs", (t) => {
  const long = "part-" + "x".repeat(124);
  const nested = (v) => Array.from({ length: 20 }).reduce((a) => [a], v);
  for (const [a, b] of [
    [long + "a", long + "b"], [{ id: "private-a" }, { id: "private-b" }],
    [[1, 2], [2, 1]], [null, false], [nested(1), nested(2)],
    [Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 3],
  ]) {
    const first = review(inventory(t, "same", a));
    const suppress = [first.decision.signals[0].fingerprint];
    assert.equal(evaluate(first, { suppress }).verdict, "PASS");
    const next = review(inventory(t, "same", b));
    assert.equal(evaluate(next, { suppress }).verdict, "REVIEW");
    assert.equal(limits(next).length, 1);
    assert.doesNotMatch(JSON.stringify([next.discovery, next.findings]), /private-b|x{124}/);
  }
});

test("changing only structured key order preserves the same policy", (t) => {
  const a = review(inventory(t, undefined, { name: "n", group: [1, 2] }));
  const b = review(inventory(t, undefined, { group: [1, 2], name: "n" }));
  assert.equal(evaluate(b, { suppress: [a.decision.signals[0].fingerprint] }).verdict, "PASS");
});

test("a stable explicit pagination destination distinguishes two providers", async (t) => {
  for (const [route, providers, expected] of [
    ["catalog", ["catalog"], 0],
    ["catalog", ["catalog", "catalog"], 1],
    ["catalog", [], 1],
    [undefined, ["catalog"], 1],
    ["catalog", ["billing"], 1],
    ["billing", ["catalog"], 1],
  ]) {
    const f = repo();
    t.after(f.close);
    const client = (pageSize) => ({
      "request.json": { service: "web", targetService: route, pageSize },
    });
    const billing = (maxPageSize) => ({
      "billing.json": { service: "billing", maxPageSize },
    });
    const extra = Object.fromEntries(providers.map((service, i) =>
      ["provider" + i + ".json", { service, maxPageSize: 20 }]));
    f.branches({ ...client(1), ...billing(12), ...extra }, client(9), billing(5));
    for (const result of [review(f), await scan("feature", "main", { cwd: f.cwd })]) {
      assert.equal(limits(result).length, expected);
      assert.equal(result.verdict, expected ? "REVIEW" : "PASS");
    }
  }
});

test("route changes and explicit cross-provider policies cannot silently lose warnings", (t) => {
  for (const explicit of [false, true]) {
    const f = repo();
    t.after(f.close);
    const client = (pageSize, targetService) => ({
      "request.json": { targetService, pageSize },
    });
    const billing = (maxPageSize) => ({
      "billing.json": { service: "billing", maxPageSize },
    });
    const base = { ...client(1, explicit ? "catalog" : "billing"), ...billing(12),
      "catalog.json": { service: "catalog", maxPageSize: 20 } };
    if (explicit) base[".mergeproof.json"] = { rules: [{
      id: "shared-limit", op: "lte", left: { file: "request.json", pointer: "/pageSize" },
      right: { file: "billing.json", pointer: "/maxPageSize" },
    }] };
    f.branches(base, client(9, "catalog"), billing(5));
    const r = review(f);
    assert.equal(r.verdict, explicit ? "BLOCK" : "REVIEW");
    assert.equal(r.findings[0].rule, explicit ? "shared-limit" : "inferred-lte");
  }
});

test("charge and limit require stable field-specific units to rule out incompatible dimensions", (t) => {
  for (const [before, after, expected] of [
    ["rows", "rows", "PASS"], ["items", "items", "PASS"],
    ["cents", "cents", "REVIEW"], ["dollars", "dollars", "REVIEW"],
    ["rows", "cents", "REVIEW"], ["rows", undefined, "REVIEW"],
    [undefined, undefined, "REVIEW"],
  ]) {
    const f = repo();
    t.after(f.close);
    const price = (charge) => ({ "cart.json": { charge, chargeUnit: "cents" } });
    const cap = (limit, limitUnit) => ({ "config.json": { limit, limitUnit, unit: "rows" } });
    f.branches({ ...price(1), ...cap(16, before) }, price(10), cap(5, after));
    assert.equal(review(f).verdict, expected);
  }
});

const imports = 'import a from "./request.json" with { type: "json" };\n' +
  'import b from "./provider.json" with { type: "json" };\n';
const clipped = imports + "export const effective = Math.min(a.pageSize, b.maxPageSize);";
function pagination(t, code, { extra = {}, edit = {}, explicit = false } = {}) {
  const f = repo();
  t.after(f.close);
  const client = (pageSize) => ({ "request.json": { service: "catalog", pageSize } });
  const server = (maxPageSize) => ({ "provider.json": { service: "catalog", maxPageSize } });
  const base = { ...client(1), ...server(12), "consume.mjs": code, ...extra };
  if (explicit) base[".mergeproof.json"] = { rules: [{
    id: "hard-page", op: "lte", left: { file: "request.json", pointer: "/pageSize" },
    right: { file: "provider.json", pointer: "/maxPageSize" },
  }] };
  f.branches(base, { ...client(9), ...edit }, server(5));
  return f;
}

test("standalone imports bind a cap to the exact pair, with policy taking precedence", async (t) => {
  for (const code of [clipped, imports + "export default Math.min(b.maxPageSize, a.pageSize);"]) {
    const f = pagination(t, code);
    for (const [a, b] of [["main", "feature"], ["feature", "main"]]) {
      for (const r of [audit(a, b, { cwd: f.cwd, deep: true, evidence: true }),
        await scan(a, b, { cwd: f.cwd })]) {
        assert.equal(r.verdict, "PASS", JSON.stringify(r.findings));
        assert.deepEqual(r.discovery.suggestions, []);
      }
    }
  }
  const r = review(pagination(t, clipped, { explicit: true }));
  assert.equal(r.verdict, "BLOCK");
  assert.equal(r.findings[0].rule, "hard-page");
});

test("raw, ambiguous, changed and unrelated pagination uses retain the warning", (t) => {
  for (const [code, options] of [
    [imports + "if (a.pageSize > b.maxPageSize) throw Error();"],
    [clipped.replace("min", "max")], [clipped.replace(");", ") + 1;")],
    [clipped.replace("b.maxPageSize", "a.maxPageSize")],
    [clipped.replace("provider.json", "else.json"), { extra: { "else.json": {} } }],
    [clipped.replace("a.pageSize", "a.other.pageSize")],
    [clipped.replace("effective", "Math")], ["/*" + clipped + "*/"],
    [clipped + "export const raw = a.pageSize;"],
    [clipped + "Math.min = other;"],
    [clipped, { extra: { "other.js": "export default 1;" } }],
    [clipped, { edit: { "consume.mjs": clipped + "\n" } }],
    [clipped, { edit: { "request.json": { service: "catalog", targetService: "catalog", pageSize: 9 } } }],
    [clipped, { edit: { "new.py": "pass" } }],
  ]) {
    const r = review(pagination(t, code, options));
    assert.equal(r.verdict, "REVIEW", code);
    assert.equal(limits(r).length, 1, code);
  }
});

test("dimension checks work in either order and preserve ambiguous or declared constraints", (t) => {
  for (const [x, y, expected, explicit] of [
    ["rows", "USD", "PASS"], ["kg", "ms", "PASS"], ["seconds", "ft", "PASS"],
    ["cm", "m", "REVIEW"], ["s", "S", "REVIEW"], ["oz", "lb", "REVIEW"],
    ["kg", "unknown", "REVIEW"], ["USD", "EUR", "REVIEW"], ["kg", "ms", "BLOCK", true],
  ]) {
    const f = repo();
    t.after(f.close);
    const one = (charge) => ({ "request.yaml": "charge: " + charge + "\nchargeUnit: " + x + "\n" });
    const two = (limit) => ({ "provider.json": { limit, limitUnit: y } });
    const base = { ...one(1), ...two(12) };
    if (explicit) base[".mergeproof.json"] = { rules: [{
      id: "hard", op: "lte", left: { file: "request.yaml", pointer: "/charge" },
      right: { file: "provider.json", pointer: "/limit" },
    }] };
    f.branches(base, one(9), two(5));
    assert.equal(review(f).verdict, expected, x + "/" + y);
  }
});

test("target-only identity evidence cannot certify an unrelated incoming edit", (t) => {
  const f = repo();
  t.after(f.close);
  const order = { sku: "part-a", quantity: 10 };
  f.branches(
    { "order.json": order, "stock.json": { sku: "part-b", stock: 12 } },
    { "stock.json": { sku: "part-b", stock: 8 } },
    { "order.json": { ...order, note: "updated" } },
  );
  const r = audit("feature", "main", { cwd: f.cwd, impact: true, evidence: true });
  assert.equal(r.verdict, "INCOMPLETE");
  assert.equal(r.discovery.identityChecks, undefined);
});

test("inventory impact needs stable equal product identity and a changed numeric operand", (t) => {
  for (const [a, b, next, verdict] of [
    ["Bolt-9", "Bolt-9", "Bolt-9", "PASS"],
    ["Bolt-9", "bolt-9", "bolt-9", "INCOMPLETE"],
    [undefined, undefined, undefined, "INCOMPLETE"],
    ["Bolt-9", "Bolt-9", "Nut-2", "INCOMPLETE"],
  ]) {
    const f = repo();
    t.after(f.close);
    const cart = quantity => ({ "cart.json": { sku: a, quantity } });
    const depot = (sku, stock) => ({ "depot.json": { sku, stock } });
    f.branches({ ...cart(3), ...depot(b, 140) }, cart(17), depot(next, 22));
    for (const [source, target] of [["feature", "main"], ["main", "feature"]]) {
      const r = audit(source, target, { cwd: f.cwd, impact: true, evidence: true });
      assert.equal(r.verdict, verdict);
      if (verdict === "PASS") assert.ok(r.impact.supportedBy.includes("matched-sku"));
    }
  }
});

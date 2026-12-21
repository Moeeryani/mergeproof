import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";

assert(process.argv[2], "Provide a trusted installed package root");
const { audit, evaluate } = await import(pathToFileURL(
  resolve(process.argv[2], "skills/mergeproof/scripts/audit.mjs"),
));

const emit = (row) => console.log(JSON.stringify(row));
const states = (candidate) => ({ base: "pass", target: "pass", source: "pass", candidate });

const rc3 = process.argv[3] === "--rc3";
const revised = rc3 || process.argv[3] === "--revised";
function trial(files, inspect, unresolved = false) {
  const f = repo();
  try {
    f.branches(...files);
    const main = f.git("rev-parse", "main");
    const branch = f.git("rev-parse", "feature");
    const base = f.git("merge-base", main, branch);
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    const check = inspect([base, main, branch, tree].map((ref) =>
      (name) => f.git("show", ref + ":" + name)));
    const review = (source, target) => {
      const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true });
      assert.equal(r.tree, tree);
      assert.equal(r.decision.coverage.complete, !unresolved);
      assert.equal(r.decision.coverage.views[0].unresolved, Number(unresolved));
      assert.equal(r.verdict, unresolved ? "INCOMPLETE" : r.findings.length ? "REVIEW" : "PASS");
      assert.equal(r.decision.signals.length, r.findings.length);
      for (const s of r.decision.signals) {
        assert.equal(s.evidence, "E2");
        assert.equal(s.attribution, "merge-induced");
        assert.equal(s.suppressed, false);
      }
      return check(r);
    };
    const result = review(branch, main);
    assert.deepEqual(review(main, branch), result);
    return { tree, ...result };
  } finally {
    f.close();
  }
}

const products = ["A:1", "B_2", "C.3"];
const cart = (n) => ({ "cart.json": { "dept/~": products.slice(0, 2).map(
  (sku, i) => ({ sku, quantity: n + i }),
) } });
const store = (order, levels) => ({ "store.json": { list: order.map(
  (i) => ({ sku: products[i], stock: levels[i] }),
) } });

function inventory(views) {
  const matches = views.map((read) => {
    const orders = JSON.parse(read("cart.json"))["dept/~"];
    const rows = JSON.parse(read("store.json")).list;
    const stock = new Map(rows.map((item) => [item.sku, item.stock]));
    assert.equal(stock.size, 3);
    assert.equal(orders.length, 2);
    return orders.filter(({ sku, quantity }) => {
      assert(stock.has(sku));
      return quantity > stock.get(sku);
    }).map(({ sku }) => sku).sort();
  });
  assert.deepEqual(matches.slice(0, 3), [[], [], []]);
  const failures = matches[3];
  return (r) => {
    const suggestions = r.discovery.suggestions;
    assert.equal(suggestions.length, 2);
    const expected = [];
    for (const [i, sku] of products.slice(0, 2).entries()) {
      const p = suggestions.find((item) => item.left.pointer === "/dept~1~0/" + i + "/quantity");
      const selectors = [{ at: 1, field: "sku", value: sku }];
      assert.deepEqual(p.left, { file: "cart.json", pointer: "/dept~1~0/" + i + "/quantity", selectors });
      assert.deepEqual(p.right, { file: "store.json", pointer: "/list/" + i + "/stock", selectors });
      assert.equal(p.op, "lte");
      assert.deepEqual(p.states, states(failures.includes(sku) ? "mismatch" : "pass"));
      if (failures.includes(sku)) expected.push(p.id);
    }
    assert.deepEqual(r.findings.map((finding) => {
      assert.equal(finding.rule, "inferred-lte");
      return finding.id;
    }).sort(), expected.sort());
    return { failures, verdict: r.verdict };
  };
}

for (const order of ["012", "021", "102", "120", "201", "210"]) {
  for (const levels of [[10, 11, 3], [12, 15, 3], [9, 11, 3], [10, 9, 3], [9, 9, 3]]) {
    const base = { ...cart(1), ...store([0, 1, 2], [30, 30, 30]) };
    emit({ order, levels, ...trial([base, cart(10), store([...order].map(Number), levels)], inventory) });
  }
}

function warning(field, value, prior) {
  const [left, right] = field === "sku" ? ["quantity", "stock"] : ["pageSize", "maxPageSize"];
  const request = (n) => ({ "request.json": { [left]: n } });
  const limit = (n) => ({ "limit.json": { [right]: n, [field]: value } });
  return trial([{ ...request(4), ...limit(32) }, request(17), limit(16)], () => (r) => {
    assert.equal(r.findings.length, 1);
    assert.equal(r.findings[0].rule, "inferred-lte");
    const fingerprint = r.decision.signals[0].fingerprint;
    const raw = structuredClone(r.findings);
    const policy = evaluate(r, { suppress: [prior ?? fingerprint] });
    assert.deepEqual(policy.findings, raw);
    assert.equal(policy.verdict, prior && prior !== fingerprint ? "REVIEW" : "PASS");
    assert.equal(policy.decision.signals[0].suppressed, policy.verdict === "PASS");
    return { fingerprint, verdict: policy.verdict };
  });
}

for (const field of ["sku", "service"]) {
  for (const [change, before, after, supported] of [
    ["case", "alpha", "Alpha", true],
    ["type", 7, "7", true],
    ["integer", 0, Number.MAX_SAFE_INTEGER, true],
    ["128", "x".repeat(127) + "a", "x".repeat(127) + "b", true],
    ["129", "x".repeat(128) + "a", "x".repeat(128) + "b", false],
    ["object", { key: "a" }, { key: "b" }, false],
  ]) {
    const first = warning(field, before);
    assert.equal(first.verdict, "PASS");
    const next = warning(field, after, first.fingerprint);
    assert.notEqual(first.tree, next.tree);
    if (revised || supported) assert.equal(next.verdict, "REVIEW");
    emit({ field, change, supported: revised || supported, raw: 1, reused: next.verdict });
  }
}

// Run only authored strings after checking them against all four Git snapshots.
// No repository blobs, upstream modules or caller-provided programs are executed.
function rejects(read, files) {
  const cwd = mkdtempSync(join(tmpdir(), "mp-guard-"));
  try {
    for (const [file, source] of Object.entries(files)) {
      assert.equal(read(file), source.trim());
      writeFileSync(join(cwd, file), source);
    }
    const p = spawnSync(process.execPath, ["--input-type=module", "-e", `
      try { await import("./check.mjs"); }
      catch (e) {
        if (!(e instanceof RangeError && e.message === "over")) throw e;
        process.exitCode = 42;
      }
    `], { cwd, encoding: "utf8", env: {}, timeout: 5000 });
    assert([0, 42].includes(p.status), p.error?.message ?? p.stderr);
    return p.status === 42;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

const request = (n) => ({ "request.mjs": `export const n = ${n};\n` });
const limit = (n) => ({ "limit.mjs": `export const cap = ${n};\n` });
const guard = (expr) => `if (${expr}) throw new RangeError("over");\n`;
const getter = (expr) => `const read = () => ${expr};\n` + guard("read() > cap");
for (const [name, code, rejected] of [
  ["direct", guard("n > cap"), [17]],
  ["request", getter("n"), [17]],
  ["maximum", "const read = () => cap;\n" + guard("n > read()"), [17]],
  ["plus", getter("n + 1"), [16, 17]],
  ["minus", getter("n - 1"), []],
  ["capped", getter("Math.min(n, cap)"), []],
  ["shadow", "const read = () => n;\nfunction check(read) {\n" +
    guard("read() > cap") + "}\ncheck(() => 4);\n", []],
]) {
  for (const n of [15, 16, 17]) {
    const base = {
      ...request(4), ...limit(32),
      "check.mjs": 'import { n } from "./request.mjs";\nimport { cap } from "./limit.mjs";\n' + code,
    };
    const unresolved = rc3 ? name === "shadow" : revised && name === "capped";
    const result = trial([base, request(n), limit(16)], (reads) => {
      const snapshots = [base, { ...base, ...request(n) }, { ...base, ...limit(16) },
        { ...base, ...request(n), ...limit(16) }];
      const outcomes = reads.map((read, i) => rejects(read, snapshots[i]));
      assert.deepEqual(outcomes, [false, false, false, rejected.includes(n)]);
      return (r) => {
        const rules = r.semantic.rules;
        assert(rules.length <= 1);
        if (revised) assert.equal(rules.length, Number(rc3 || name !== "shadow"));
        else if (name === "direct") assert.equal(rules.length, 1);
        if (rules.length) {
          assert.equal(rules[0].file, "check.mjs");
          assert.equal(rules[0].line, name === "direct" ? 3 : name === "shadow" ? 5 : 4);
          // Runtime outcomes are independent of what the static model can
          // prove. The same unsupported body appears in all four snapshots.
          const expected = unresolved
            ? { base: "unknown", target: "unknown", source: "unknown", candidate: "unknown" }
            : states(outcomes[3] ? "fail" : "pass");
          assert.deepEqual(rules[0].states, expected);
        }
        assert.equal(r.findings.length, rules.length && outcomes[3] ? 1 : 0);
        for (const f of r.findings) {
          assert.equal(f.rule, "source-constraint");
          assert.equal(f.file, rules[0].file);
          assert.equal(f.line, rules[0].line);
        }
        return { rejects: outcomes[3], comparisons: rules.length, verdict: r.verdict };
      };
    }, unresolved);
    emit({ name, n, ...result });
  }
}

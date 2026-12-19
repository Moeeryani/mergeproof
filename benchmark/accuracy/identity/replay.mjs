// Offline, constructed projections. Import only a trusted, verified package.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";
import { tally } from "../../mergeproof-bench/score.mjs";

const root = process.argv[2];
assert(root, "Pass a trusted installed MergeProof package root");
const { audit, evaluate } = await import(
  pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs"))
);
const labels = readFileSync(new URL("../reserve/labels.jsonl", import.meta.url), "utf8")
  .trim().split("\n").map(JSON.parse);
assert.equal(labels.length, 15);

function trial({ service, sku, request, maximum, outcome, batch = false }) {
  const f = repo();
  try {
    const left = service ? "pageSize" : "quantity";
    const right = service ? "maxPageSize" : "stock";
    const identity = service ? { service } : { sku };
    const client = (n) => ({ "client.json": { ...identity, [left]: n } });
    const provider = (n) => ({ "provider.json": { ...identity, [right]: n } });
    const chair = (stock) => batch
      ? { "other.json": { sku: "UNCOMFORTABLE-CHAIR", stock } }
      : {};
    f.branches(
      { ...client(1), ...provider(batch ? 11 : Math.max(request, maximum) + 1), ...chair(100) },
      client(request),
      { ...provider(maximum), ...chair(2) },
    );
    const target = f.git("rev-parse", "main");
    const source = f.git("rev-parse", "feature");
    const base = f.git("merge-base", target, source);
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    for (const ref of [base, target, source, tree]) {
      const read = (file) => JSON.parse(f.git("show", ref + ":" + file));
      const order = read("client.json");
      const limit = read("provider.json");
      assert.deepEqual(order, { ...identity, [left]: [target, tree].includes(ref) ? request : 1 });
      assert.deepEqual(limit, {
        ...identity,
        [right]: [source, tree].includes(ref) ? maximum : batch ? 11 : Math.max(request, maximum) + 1,
      });
      if (service) {
        // Passing parents are a construction check. Only upstream assertions
        // label the candidate, including a successful capped response.
        if (ref !== tree) assert(order[left] <= limit[right]);
      } else {
        const batches = [limit];
        if (batch) {
          const other = read("other.json");
          assert.equal(other.stock, [source, tree].includes(ref) ? 2 : 100);
          assert.notEqual(other.sku, order.sku);
          batches.push(other);
        }
        const available = batches.some((b) => b.sku === order.sku && b.stock >= order.quantity);
        assert.equal(available, ref !== tree || outcome !== "reject");
      }
    }
    const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true });
    assert.equal(r.tree, tree);
    const comparisons = {};
    for (const p of r.discovery.suggestions) {
      assert.equal(p.op, "lte");
      assert.deepEqual(p.left, { file: "client.json", pointer: "/" + left });
      const file = p.right.file;
      assert(file === "provider.json" || (batch && file === "other.json"));
      assert.equal(p.right.pointer, "/" + right);
      assert(!Object.hasOwn(comparisons, file));
      const signal = r.decision.signals.find((s) =>
        s.indices.some((i) => r.findings[i].id === p.id));
      if (signal) {
        assert.equal(signal.rule, "inferred-lte");
        assert.equal(signal.attribution, "merge-induced");
        assert.equal(signal.evidence, "E2");
      }
      comparisons[file] = { state: p.states.candidate, hit: !!signal };
    }
    const hits = Object.values(comparisons).filter((x) => x.hit).length;
    const result = {
      tree, verdict: r.verdict, complete: r.decision.coverage.complete,
      comparisons, extraSignals: r.decision.signals.length - hits,
    };
    return { r, result };
  } finally {
    f.close();
  }
}

const previous = trial({ service: "previous", request: 9, maximum: 5 });
assert.equal(previous.r.decision.signals.length, 1);
const suppress = [previous.r.decision.signals[0].fingerprint];
const rows = labels.map(({ project, field, request, maximum, outcome }, index) => {
  const { r, result } = trial({ service: project, request, maximum, outcome });
  return {
    cohort: "pagination", row: index + 1, project, field, expected: outcome === "reject",
    ...result, reused: evaluate(r, { suppress }).verdict,
  };
});
for (const [request, maximum, outcome] of [[2, 20, "accept"], [20, 2, "reject"], [2, 2, "accept"]]) {
  const { result } = trial({ sku: "ELEGANT-LAMP", request, maximum, outcome });
  rows.push({ cohort: "stock", request, maximum, expected: outcome === "reject", ...result });
}
for (const maximum of [10, 9]) {
  const outcome = maximum === 9 ? "reject" : "accept";
  const { result } = trial({ sku: "EXPENSIVE-TOASTER", request: 10, maximum, outcome, batch: true });
  rows.push({ cohort: "batches", maximum, expected: outcome === "reject", ...result });
}
for (const row of rows) console.log(JSON.stringify(row));

function score(cohort, file = "provider.json") {
  const group = rows.filter((r) => r.cohort === cohort);
  return {
    ...tally(group.map((r) => ({
      expected: file === "provider.json" && r.expected,
      observed: r.comparisons[file]?.hit ?? false,
      complete: r.complete,
      block: r.verdict === "BLOCK",
    }))),
    absent: group.filter((r) => !r.comparisons[file]).length,
  };
}
console.error(JSON.stringify({
  pagination: score("pagination"),
  retainedAfterReuse: rows.filter((r) => r.expected && r.reused === "REVIEW").length,
  stock: score("stock"),
  matchingBatch: score("batches"),
  unrelatedBatch: score("batches", "other.json"),
}, null, 2));

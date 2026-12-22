// Authored, post-implementation controls. Keep separate from the frozen
// development and projection scores. Use the same trees for both packages.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";

const candidateRC = ({ "--rc4": 4, "--rc5": 5, "--rc6": 6, "--rc7": 7 })[process.argv[4]] ?? 3;
assert(process.argv[2] && process.argv[3], "Supply installed RC.2 and RC.3 roots");
const packages = await Promise.all(process.argv.slice(2, 4).map((root) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")))));
const trees = new Set();

function trial(kind, base, one, two, violates) {
  const f = repo();
  try {
    f.branches(base, one, two);
    const target = f.git("rev-parse", "main"), source = f.git("rev-parse", "feature");
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    assert(!trees.has(tree));
    trees.add(tree);
    const fails = (ref) => violates((name) => JSON.parse(f.git("show", ref + ":" + name)));
    for (const parent of [target, source, f.git("merge-base", target, source)])
      assert.equal(fails(parent), false);
    const expected = fails(tree);
    const [before, after] = packages.map(({ audit }, index) => {
      function run(a, b) {
        const r = audit(a, b, { cwd: f.cwd, deep: true, evidence: true });
        assert.equal(r.version, "0.4.0-rc." + (index ? candidateRC : 2));
        assert.equal(r.tree, tree);
        assert(r.decision.coverage.complete);
        assert(r.findings.length <= 1);
        for (const finding of r.findings) {
          assert.equal(finding.rule, "inferred-lte");
          assert.deepEqual(finding.states, { base: "pass", target: "pass", source: "pass", candidate: "mismatch" });
        }
        assert.equal(r.verdict, r.findings.length ? "REVIEW" : "PASS");
        return r.verdict;
      }
      const result = run(source, target);
      assert.equal(result, run(target, source));
      return result;
    });
    assert.equal(after === "REVIEW", expected);
    console.log(JSON.stringify({ kind, tree, expected, before, after }));
  } finally {
    f.close();
  }
}

const services = ["catalog", "billing"];
for (const n of [9, 10, 11]) {
  for (const destination of services) {
    const client = (pageSize) => ({
      "client.json": { service: "web", targetService: destination, pageSize },
    });
    const provider = (service, maxPageSize) => ({
      [service + ".json"]: { service, maxPageSize },
    });
    for (const changed of services)
      trial("route", { ...client(2), ...provider("catalog", 20), ...provider("billing", 20) },
        client(n), provider(changed, 10), (read) => {
          const request = read("client.json");
          return request.pageSize > read(request.targetService + ".json").maxPageSize;
        });
  }
  for (const limitUnit of ["cents", "rows"]) {
    const cart = (charge) => ({ "cart.json": { charge, chargeUnit: "cents" } });
    const service = (limit) => ({ "service.json": { limit, limitUnit } });
    trial("units", { ...cart(2), ...service(20) }, cart(n), service(10), (read) => {
      const config = read("service.json");
      // The row count constrains only the page. The cart has a separate
      // ceiling of 20 cents when no monetary limit is configured.
      return read("cart.json").charge > (config.limitUnit === "cents" ? config.limit : 20);
    });
  }
}
assert.equal(trees.size, 18);

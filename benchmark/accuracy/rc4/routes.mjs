// Project only the frozen service identities, ports and operation addresses.
// Every request and hard maximum below belongs to a constructed contract.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";

const candidateRC = ({ "--rc6": 6, "--rc7": 7 })[process.argv[4]] ?? 4;
const labels = JSON.parse(readFileSync(new URL("labels.json", import.meta.url)));
const packages = await Promise.all(process.argv.slice(2, 4).map((root) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")))));
assert.equal(packages.length, 2);
const trees = new Set();
for (const { project, caller, address, providers } of labels) {
  const request = (pageSize) => ({
    "operation.json": { service: caller[0], targetAddress: address[1], pageSize },
  });
  const provider = ([service, servicePort], maxPageSize) => ({
    [service + ".json"]: { service, servicePort, maxPageSize },
  });
  for (const changed of providers) {
    for (const size of [9, 10, 11]) {
      const f = repo();
      try {
        f.branches({ ...request(2), ...provider(providers[0], 20), ...provider(providers[1], 20) },
          request(size), provider(changed, 10));
        const target = f.git("rev-parse", "main"), source = f.git("rev-parse", "feature");
        f.git("merge", "--no-edit", "feature");
        const tree = f.git("write-tree");
        assert(!trees.has(tree));
        trees.add(tree);
        function oracle(ref) {
          const data = (path) => JSON.parse(f.git("show", ref + ":" + path));
          const client = data("operation.json");
          const matches = providers.map(([name]) => data(name + ".json"))
            .filter((row) => row.service + ":" + row.servicePort === client.targetAddress);
          assert.equal(matches.length, 1);
          return { destination: matches[0].service, fails: client.pageSize > matches[0].maxPageSize };
        }
        for (const p of [f.git("merge-base", target, source), target, source])
          assert(!oracle(p).fails);
        const { destination, fails } = oracle(tree);
        const [before, after] = packages.map(({ audit }, i) => {
          function check(a, b) {
            const r = audit(a, b, { cwd: f.cwd, evidence: true, deep: true });
            assert.equal(r.version, "0.4.0-rc." + (i ? candidateRC : 3));
            assert.equal(r.tree, tree);
            assert(r.decision.coverage.complete);
            const compared = r.discovery.suggestions.map((s) => {
              assert.equal(s.left.file, "operation.json");
              assert.equal(s.left.pointer, "/pageSize");
              assert.equal(s.right.pointer, "/maxPageSize");
              assert.equal(s.op, "lte");
              return s.right.file;
            }).sort();
            if (i) assert.deepEqual(compared, [destination + ".json"]);
            assert.equal(r.findings.length, Number(r.verdict === "REVIEW"));
            for (const hit of r.findings) {
              const match = r.discovery.suggestions.find((s) => s.id === hit.id);
              assert.equal(match.right.file, changed[0] + ".json");
              assert.equal(hit.rule, "inferred-lte");
              assert.deepEqual(hit.states, {
                base: "pass", target: "pass", source: "pass", candidate: "mismatch",
              });
              assert.equal(r.decision.signals[0].evidence, "E2");
            }
            assert.equal(r.verdict, (i ? fails : size > 10) ? "REVIEW" : "PASS");
            return { compared, verdict: r.verdict };
          }
          const result = check(source, target);
          assert.deepEqual(check(target, source), result);
          return result;
        });
        console.log(JSON.stringify({ project, tree, size, changed: changed[0], destination, fails, before, after }));
      } finally {
        f.close();
      }
    }
  }
}
assert.equal(trees.size, 12);

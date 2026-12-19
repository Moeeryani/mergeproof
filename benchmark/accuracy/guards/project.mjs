// Use only a verified local package and data from the pinned assertions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";

assert(process.argv[2], "Provide a trusted installed package directory");
const { audit, evaluate } = await import(pathToFileURL(
  resolve(process.argv[2], "skills/mergeproof/scripts/audit.mjs"),
));
const { guards, identities } = JSON.parse(readFileSync(new URL("labels.json", import.meta.url)));
const emit = (row) => console.log(JSON.stringify(row));

function trial(left, right, extra, value, bound, inspect) {
  const f = repo();
  try {
    f.branches({ ...left(-2), ...right(10000), ...extra }, left(value), right(bound));
    const a = f.git("rev-parse", "main"), b = f.git("rev-parse", "feature");
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    function read(source, target) {
      const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true });
      assert.equal(r.tree, tree);
      assert.equal(r.findings.length, r.decision.signals.length);
      assert(r.findings.length <= 1);
      for (const s of r.decision.signals) {
        assert.equal(s.evidence, "E2");
        assert.equal(s.attribution, "merge-induced");
      }
      return { tree, complete: r.decision.coverage.complete, ...inspect(r) };
    }
    const result = read(a, b);
    assert.deepEqual(result, read(b, a));
    return result;
  } finally {
    f.close();
  }
}

for (const [i, [, , n, cap, op, reject]] of guards.entries()) {
  assert(Number.isSafeInteger(n) && Number.isSafeInteger(cap));
  assert(n > -2 && n < 10000 && cap >= 0 && [">", ">="].includes(op));
  const check = 'import {n} from "./n.mjs"; import {cap} from "./cap.mjs";\n' +
    'const read = () => n;\nif (read() ' + op + ' cap) throw Error();\n';
  const row = trial((v) => ({ "n.mjs": "export const n = " + v }),
    (v) => ({ "cap.mjs": "export const cap = " + v }), { "check.mjs": check }, n, cap,
    (r) => {
      for (const f of r.findings) {
        assert.equal(f.rule, "source-constraint");
        assert.equal(f.file, "check.mjs");
        assert.equal(f.line, 3);
      }
      return { comparison: r.semantic.rules[0]?.states.candidate ?? null, verdict: r.verdict };
    });
  emit({ guard: i, reject, ...row });
}

function warning(sku, previous) {
  return trial((quantity) => ({ "order.json": { quantity } }),
    (stock) => ({ "stock.json": { stock, sku } }), {}, 12, 8, (r) => {
      assert.equal(r.verdict, "REVIEW");
      assert.equal(r.findings[0].rule, "inferred-lte");
      const fingerprint = r.decision.signals[0].fingerprint;
      const result = evaluate(r, { suppress: [previous ?? fingerprint] });
      assert.deepEqual(result.findings, r.findings);
      return { fingerprint, verdict: result.verdict };
    });
}
for (const [line, a, b, equal] of identities) {
  const prior = warning(a);
  assert.equal(prior.verdict, "PASS");
  const { fingerprint, ...next } = warning(b, prior.fingerprint);
  emit({ line, equal, before: prior.tree, ...next });
}

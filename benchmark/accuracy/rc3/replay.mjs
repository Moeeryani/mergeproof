// Use the same constructed Git histories and frozen labels for each package.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";

const candidateRC = ({ "--rc4": 4, "--rc5": 5, "--rc6": 6, "--rc7": 7 })[process.argv[3]] ?? 3;
const root = resolve(process.argv[2], "skills/mergeproof/scripts");
const load = (name) => import(pathToFileURL(resolve(root, name + ".mjs")));
const { audit } = await load("audit");
const { javascript } = await load("javascript");
const labels = JSON.parse(readFileSync(new URL("labels.json", import.meta.url)));
const seen = new Set();
const input = (n) => ({ "input.js": `export const n = ${n};` });
const bound = (high) => ({ "bound.js": `export const high = ${high};` });

for (const [kind, rows] of Object.entries(labels)) {
  for (const [line, n, low, high, expected] of rows) {
    const clamp = kind === "clamp";
    const initial = clamp ? low - 1 : low;
    const body = clamp ? "Math.max(low, Math.min(n, high))" : "n";
    const code = [
      'import {n} from "./input.js";',
      'import {high} from "./bound.js";',
      `const low = ${low};`,
      `const read = () => ${body};`,
      "if (read() < low) throw new RangeError();",
      "if (read() > high) throw new RangeError();",
    ].join("\n");
    const f = repo();
    try {
      f.branches({ ...input(initial), ...bound(100), "check.js": code }, input(n), bound(high));
      const target = f.git("rev-parse", "main");
      const source = f.git("rev-parse", "feature");
      f.git("merge", "--no-edit", "feature");
      const tree = f.git("write-tree");
      assert(!seen.has(tree));
      seen.add(tree);
      function check(source, target) {
        const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true, counterexamples: true });
        assert.equal(r.tree, tree);
        const baseline = r.version === "0.4.0-rc.2";
        if (!baseline) assert.equal(r.version, "0.4.0-rc." + candidateRC);
        const unknown = baseline && clamp;
        const rejected = !clamp && !expected;
        assert.equal(r.semantic.rules.length, 2);
        for (const [i, rule] of r.semantic.rules.entries()) {
          assert.equal(rule.line, 5 + i);
          const prior = unknown ? "unknown" : "pass";
          assert.deepEqual(rule.states, {
            base: prior, target: prior, source: prior,
            candidate: rejected && i === 1 ? "fail" : prior,
          });
        }
        assert.equal(r.verdict, unknown ? "INCOMPLETE" : rejected ? "REVIEW" : "PASS");
        assert.equal(r.decision.coverage.complete, !unknown);
        assert.equal(r.findings.length, Number(rejected));
        if (rejected) {
          assert.equal(r.decision.signals[0].attribution, "merge-induced");
          assert.equal(r.properties.find((p) => p.witness !== null).witness, n);
        }
        return { kind, line, tree, verdict: r.verdict, complete: !unknown };
      }
      const result = check(source, target);
      assert.deepEqual(result, check(target, source));
      // Fractional results have no integer witness. Verify the numeric
      // model directly as well as the two public guard comparisons.
      if (clamp && result.complete) {
        const { numericValue } = await load("numeric");
        const model = javascript("check.js", code);
        const values = { ...model.values, n, high };
        const link = (file, key) => ({ file, key, model: { ...model, values } });
        result.value = numericValue({ call: "read" }, "check.js", link, () => model);
        assert.equal(result.value, expected);
      }
      console.log(JSON.stringify(result));
    } finally {
      f.close();
    }
  }
}
assert.equal(seen.size, 12);

import { domains, scenario } from "./fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
const stats = {
  cases: 0,
  gitConflicts: 0,
  bothParentsPassButCombinedFails: 0,
  sourceRegressions: 0,
  safe: 0,
  truePositive: 0,
  trueNegative: 0,
  falsePositive: 0,
  falseNegative: 0,
  repairsVerified: 0,
};
for (const domain of domains) {
  for (let i = 0; i < 10; i++) {
    const f = scenario(domain, i);
    try {
      const r = audit("feature", "main", { cwd: f.cwd });
      f.git("merge", "--no-edit", "feature");
      assert.equal(f.git("rev-parse", "HEAD^{tree}"), r.tree);
      assert(f.oracle(r.target) && f.oracle(r.base));
      const bad = !f.oracle("HEAD"),
        flag = r.verdict === "BLOCK";
      stats.cases++;
      stats.gitConflicts += r.conflicts.length;
      stats[
        bad
          ? f.oracle(r.source)
            ? "bothParentsPassButCombinedFails"
            : "sourceRegressions"
          : "safe"
      ]++;
      stats[
        bad
          ? flag
            ? "truePositive"
            : "falseNegative"
          : flag
            ? "falsePositive"
            : "trueNegative"
      ]++;
      if (bad) {
        f.repair();
        assert(f.oracle("HEAD"));
        assert.equal(audit("HEAD", r.target, { cwd: f.cwd }).verdict, "REVIEW");
        stats.repairsVerified++;
      }
    } finally {
      f.close();
    }
  }
  console.error("Completed", domain[0]);
}
console.log(JSON.stringify(stats, null, 2));
if (stats.falseNegative || stats.falsePositive) process.exitCode = 1;

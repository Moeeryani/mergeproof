// Synthetic workload sizes are fixed before timing. The unchanged barrel
// module sorts behind every background module, including above the cap.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir, cpus, availableParallelism } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { repo } from "./fixtures.mjs";
import { scan, audit } from "../skills/mergeproof/scripts/audit.mjs";
import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";

if (process.argv[2] === "--reference") {
  const r = audit("feature", "main", { impact: true, evidence: true });
  console.log(
    JSON.stringify({
      tree: r.tree,
      verdict: r.verdict,
      findings: r.findings,
      files: r.semantic.files,
      peakRssKiB: process.resourceUsage().maxRSS,
    }),
  );
} else {
  console.log(
    JSON.stringify({
      node: process.version,
      cpu: cpus()[0]?.model,
      parallelism: availableParallelism(),
      platform: process.platform,
    }),
  );
  for (const n of [100, 800, 3000, 12000]) {
    const f = repo(),
      cacheDir = mkdtempSync(join(tmpdir(), "mp-bench-"));
    try {
      // Avoid background packing during a sample. Pack each fixture once
      // before timing so reference and scan see the same storage layout.
      f.git("config", "gc.auto", "0");
      const files = {
        "package.json": { workspaces: ["packages/*"] },
        "packages/core/package.json": { name: "core" },
        "packages/ui/package.json": { name: "ui" },
        "packages/core/api.ts": "export function order(){return {price:1}}",
        "packages/core/index.ts": 'export {order as buy} from "./api"',
        "packages/ui/view.ts": "",
      };
      for (let i = 3; i < n; i++)
        files["packages/background/m" + i + ".ts"] =
          "export const item" + i + " = { id: " + i + ", label: 'item' };\n";
      f.branches(
        files,
        { "packages/core/api.ts": "export function order(){return {cost:1}}" },
        {
          "packages/ui/view.ts":
            'import {buy as checkout} from "../core"; checkout().price',
        },
      );
      f.git("repack", "-ad");
      const row = { modules: n, changed: 2, referenceMs: [], warmMs: [] };
      function reference() {
        const start = performance.now();
        const proc = spawnSync(
          process.execPath,
          ["--max-old-space-size=1536", fileURLToPath(import.meta.url), "--reference"],
          { cwd: f.cwd, encoding: "utf8" },
        );
        row.referenceMs.push(Math.round(performance.now() - start));
        assert.equal(proc.status, 0, proc.stderr);
        return JSON.parse(proc.stdout);
      }
      const run = () =>
        scan("feature", "main", { cwd: f.cwd, cacheDir, memoryMb: 384 });
      const cold = await run();
      assert.equal(
        cold.performance.status,
        "completed",
        JSON.stringify(cold.gaps),
      );
      const ref = reference();
      row.referenceFindings = ref.findings.length;
      row.referenceVerdict = ref.verdict;
      assert.equal(cold.tree, ref.tree);
      assert.ok(cold.findings.some((x) => x.rule === "return-field"));
      assert.equal(cold.schedule.omitted, Math.max(0, n - 3000));
      row.referenceFiles = ref.files;
      assert.equal(ref.files, n);
      if (n <= 3000) {
        assert.deepEqual(cold.findings, ref.findings);
        assert.equal(cold.verdict, ref.verdict);
      } else {
        assert.equal(cold.verdict, "INCOMPLETE");
        // Deep audit expands with the heap. The bounded worker still omits 9000.
        assert.equal(ref.verdict, "REVIEW");
        assert.deepEqual(ref.findings, cold.findings);
      }
      row.coldMs = cold.performance.elapsedMs;
      row.verdict = cold.verdict;
      row.findings = cold.findings.length;
      row.omitted = cold.schedule.omitted;
      row.peakRssKiB = cold.performance.peakRssKiB;
      for (let i = 0; i < 3; i++) {
        if (i > 0) assert.deepEqual(reference().findings, ref.findings);
        const warm = await run();
        const { performance: p, ...report } = warm;
        const { performance: ignored, ...before } = cold;
        assert.deepEqual(report, before);
        assert.equal(p.cache.modelMisses, 0);
        assert.equal(p.cache.indexMisses, 0);
        assert.equal(p.cache.graphHits, 1);
        row.peakRssKiB = Math.max(row.peakRssKiB, p.peakRssKiB);
        row.warmMs.push(p.elapsedMs);
        row.hits = p.cache.modelHits;
      }
      // Keep the original 384 MiB observations. Measure the explicit larger
      // budget separately and check both the defect and the repair.
      const expanded = () => scan("feature", "main", {
        cwd: f.cwd, cacheDir, memoryMb: 1536, maxModules: 12000,
      });
      if (n === 12000) {
        const full = await expanded();
        assert.equal(full.tree, ref.tree);
        assert.equal(full.schedule.selected, n);
        assert.equal(full.schedule.omitted, 0);
        assert.equal(full.verdict, "REVIEW");
        assert.deepEqual(full.findings, cold.findings);
        const warm = await expanded();
        assert.deepEqual(warm.findings, full.findings);
        assert.equal(warm.verdict, full.verdict);
        row.expanded = {
          selected: full.schedule.selected, omitted: full.schedule.omitted,
          verdict: full.verdict, elapsedMs: full.performance.elapsedMs,
          warmMs: warm.performance.elapsedMs, hits: warm.performance.cache.modelHits,
          peakRssKiB: Math.max(full.performance.peakRssKiB, warm.performance.peakRssKiB),
        };
      }
      f.git("switch", "-q", "feature");
      f.commit("repair", {
        "packages/ui/view.ts":
          'import {buy as checkout} from "../core"; checkout().cost',
      });
      const edited = await run();
      assert.ok(!edited.findings.some((f) => f.rule === "return-field"));
      assert.equal(edited.performance.cache.modelMisses, 1);
      assert.equal(edited.performance.cache.indexMisses, 1);
      if (row.expanded) {
        const fixed = await expanded();
        assert.equal(fixed.verdict, "PASS");
        assert.equal(fixed.schedule.omitted, 0);
        assert.deepEqual(fixed.findings, []);
        row.expanded.repaired = fixed.verdict;
      }
      row.editedMs = edited.performance.elapsedMs;
      row.peakRssKiB = Math.max(row.peakRssKiB, edited.performance.peakRssKiB);
      const median = (times) => [...times].sort((a, b) => a - b)[1];
      row.referenceMedian = median(row.referenceMs);
      row.warmMedian = median(row.warmMs);
      row.warmDeltaPercent = Math.round(
        100 * (row.warmMedian / row.referenceMedian - 1),
      );
      row.targetMs = { 100: 1000, 800: 5000, 3000: 15000, 12000: 60000 }[n];
      row.withinTimeTarget = row.warmMedian < row.targetMs;
      console.log(JSON.stringify(row));
    } finally {
      f.close();
      removeTemp(cacheDir);
    }
  }
}

// Post-implementation invalidation controls. No rows enter a precision score.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../../fixtures.mjs";
import { removeTemp } from "../../../skills/mergeproof/scripts/cleanup.mjs";

const { audit, scan } = await import(pathToFileURL(resolve(process.argv[2],
  "skills/mergeproof/scripts/audit.mjs")));
const client = (pageSize) => ({
  "request.json": { service: "front", targetService: "catalog", pageSize },
});
const server = (maxPageSize) => ({
  "other.json": { service: "other", maxPageSize },
});
const target = { service: "catalog", maxPageSize: 200 };

function fields(n) {
  const files = {};
  // Divide across files to stay inside the ordinary per-document field budget.
  for (let i = 0; i < n; i += 8000)
    files["data-" + i + ".json"] = Object.fromEntries(
      Array.from({ length: Math.min(8000, n - i) }, (_, j) => ["x" + j, false]));
  return files;
}

function nested(n) {
  let value = {};
  while (n-- > 0) value = { child: value };
  return { "deep.json": value };
}

async function trial(name, extra, clear) {
  const f = repo();
  const cacheDir = mkdtempSync(join(tmpdir(), "mp-bounds-"));
  try {
    // Three files, seven fields before adding any boundary inputs.
    f.branches({ ...client(1), ...server(20), "catalog.json": target, ...extra },
      client(15), server(10));
    async function check(eligible) {
      const opts = { cwd: f.cwd, cacheDir };
      for (const [a, b] of [["feature", "main"], ["main", "feature"]]) {
        const reference = audit(a, b, { cwd: f.cwd, evidence: true, deep: true });
        for (const r of [reference, await scan(a, b, opts), await scan(a, b, opts)]) {
          assert.equal(r.version, process.argv[3] === "--rc7" ? "0.4.0-rc.7" : "0.4.0-rc.6");
          assert.equal(r.tree, reference.tree);
          assert.equal(r.verdict, eligible ? "PASS" : "REVIEW", name);
          assert.equal(r.findings.length, eligible ? 0 : 1);
          if (!eligible) {
            const [finding] = r.findings;
            assert.equal(finding.rule, "inferred-lte");
            const item = r.discovery.suggestions.find((s) => s.id === finding.id);
            assert.equal(item.right.file, "other.json");
          }
        }
      }
    }
    await check(clear);
    if (clear) {
      // Keep the cache while changing only the inventory.
      f.commit("competing provider", { "new.yaml": "nested:\n  service: catalog\n  maxPageSize: 25\n" });
      await check(false);
      f.commit("unique again", { "new.yaml": null });
      await check(true);
    }
    console.log(name, "verified");
  } finally {
    removeTemp(cacheDir);
    f.close();
  }
}

for (const excess of [0, 1]) {
  const docs = Object.fromEntries(Array.from({ length: 253 + excess }, (_, i) => [i + ".json", {}]));
  await trial("documents " + (256 + excess), docs, !excess);
  await trial("fields " + (32768 + excess), fields(32761 + excess), !excess);
  await trial("depth " + (12 + excess), nested(12 + excess), !excess);
}

import { repo } from "./fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html, summary } from "../skills/mergeproof/scripts/report.mjs";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const f = repo();
try {
  const check = "checkout.test.cjs";
  f.branches(
    {
      "cart.json": { charge: 100 },
      "payment.json": { limit: 108 },
      [check]:
        'require("node:assert")(require("./cart.json").charge <= require("./payment.json").limit)',
    },
    { "cart.json": { charge: 106 } },
    { "payment.json": { limit: 102 } },
  );
  const useDocker = process.argv.includes("--docker");
  const result = audit("feature", "main", {
    cwd: f.cwd,
    deep: true,
    check: useDocker ? check : undefined,
  });
  console.log(
    "No .mergeproof.json. Cart charge rises to 106 and payment limit drops to 102.",
  );
  console.log(summary(result));
  assert.equal(result.discovery.suggestions[0].status, "combined-only");
  assert.equal(result.verdict, useDocker ? "BLOCK" : "REVIEW");
  const output = process.argv.slice(2).find((a) => a.endsWith(".html"));
  if (output) writeFileSync(output, html(result), { flag: "wx", mode: 0o600 });
} finally {
  f.close();
}

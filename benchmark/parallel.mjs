import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "./fixtures.mjs";
import { matrix } from "../skills/mergeproof/scripts/audit.mjs";

export function checkout(f, cap = 20) {
  // Keep the edits to quantity and price far enough apart for a clean merge.
  const order = (unitPriceMinor, quantity) => ({
    unitPriceMinor,
    currency: "USD",
    sku: "tea",
    taxBps: 0,
    discountBps: 0,
    quantity,
  });
  const policy = (limitMinor) => ({
    limitMinor,
    currency: "USD",
    rounding: "half-even",
  });
  f.commit("base", {
    ".mergeproof.json": {
      rules: [
        {
          id: "order-cap",
          op: "totalLte",
          left: { file: "order.json", pointer: "" },
          right: { file: "provider.json", pointer: "" },
        },
      ],
    },
    "order.json": order(10, 1),
    "provider.json": policy(30),
  });
  const edits = {
    price: { "order.json": order(12, 1) },
    units: { "order.json": order(10, 2) },
    cap: { "provider.json": policy(cap) },
  };
  for (const [ref, files] of Object.entries(edits)) {
    f.git("switch", "-qc", ref, "main");
    f.commit(ref, files);
  }
  f.git("switch", "-q", "main");
  return Object.keys(edits);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const f = repo();
  try {
    const report = matrix(checkout(f), { cwd: f.cwd, maxSize: 3 });
    assert.equal(report.testedOrders, 12);
    assert.equal(report.untestedOrders, 0);
    const read = (file) => JSON.parse(readFileSync(join(f.cwd, file), "utf8"));
    let i = 0;
    for (const c of report.combinations)
      for (const order of c.orders) {
        f.git("switch", "-qc", "trial-" + ++i, "main");
        for (const ref of order.refs) f.git("merge", "--no-edit", ref);
        assert.equal(order.tree, f.git("rev-parse", "HEAD^{tree}"));
        const { unitPriceMinor, quantity } = read("order.json");
        const { limitMinor } = read("provider.json");
        const total = unitPriceMinor * quantity;
        assert.equal(total > limitMinor, order.refs.length === 3);
        assert.equal(order.verdict, total > limitMinor ? "BLOCK" : "PASS");
        console.log(
          order.refs.join(" → "),
          total,
          "of",
          limitMinor,
          order.verdict,
        );
      }
  } finally {
    f.close();
  }
}

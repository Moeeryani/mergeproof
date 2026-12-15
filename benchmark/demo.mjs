import { domains, scenario } from "./fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html, summary } from "../skills/mergeproof/scripts/report.mjs";
import { writeFileSync } from "node:fs";
const f = scenario(domains[0], 0);
try {
  const r = audit("feature", "main", { cwd: f.cwd, deep: true });
  f.git("merge", "--no-edit", "feature");
  console.log(
    "Checkout · synthetic example\nBase: charge 100, limit 108\nTarget: charge 106, limit 108\nSource: charge 100, limit 102\nCombined: charge 106, limit 102\n",
  );
  console.log(summary(r));
  if (process.argv[2]) writeFileSync(process.argv[2], html(r), { flag: "wx" });
  if (r.verdict !== "BLOCK" || f.oracle("HEAD"))
    throw Error("Unexpected result");
  f.repair();
  console.log(
    "After raising the limit to 108: " +
      (f.oracle("HEAD") ? "contract passes" : "failed"),
  );
} finally {
  f.close();
}

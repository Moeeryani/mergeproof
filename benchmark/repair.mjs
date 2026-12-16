import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { domains, scenario } from "./fixtures.mjs";
import { repair } from "../skills/mergeproof/scripts/audit.mjs";

// Compare exact trees and independently evaluate each real Git merge before
// and after applying the preview. All writes are confined to the fixture.
const all = process.argv.includes("--all");
let repaired = 0,
  unchanged = 0;
for (const domain of domains.slice(0, all ? 6 : 1)) {
  for (let i = 0; i < (all ? 10 : 1); i++) {
    const f = scenario(domain, i);
    const plan = () => repair("feature", "main", { cwd: f.cwd });
    try {
      assert.ok(f.oracle("main") && f.oracle("feature"));
      if (i >= 8) {
        await assert.rejects(plan(), /merge-induced/);
        f.git("merge", "--no-edit", "feature");
        assert.ok(f.oracle("HEAD"));
        unchanged++;
        continue;
      }
      const r = await plan();
      assert.equal(r.status, "preview");
      f.git("merge", "--no-edit", "feature");
      assert.equal(f.git("write-tree"), r.before.tree);
      assert.equal(f.oracle("HEAD"), false);
      writeFileSync(join(f.cwd, "fix.patch"), r.patch);
      f.git("apply", "--index", "fix.patch");
      assert.equal(f.git("write-tree"), r.after.tree);
      assert.ok(f.oracle(r.after.tree));
      if (!all)
        console.log(
          r.patch +
            "\nBoth parents passed. The merge failed. The patched tree passed the checkout calculation.",
        );
      repaired++;
    } finally {
      f.close();
    }
  }
}
console.log({ repaired, unchanged });

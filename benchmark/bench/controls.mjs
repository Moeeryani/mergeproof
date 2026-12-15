import { repo } from "../fixtures.mjs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
const stats = { merges: 0, combinedOnly: 0, safe: 0 };
for (let batch = 0; batch < 20; batch++) {
  const t = repo();
  try {
    const base = {},
      a = {},
      b = {},
      expected = [];
    for (let i = 0; i < 50; i++) {
      const n = batch * 50 + i,
        ext = ["js", "ts", "py"][n % 3],
        py = ext === "py";
      const amount = "price" + n,
        limit = "cap" + n,
        consumer = "payment" + n + "." + ext;
      const decl = (name, value) =>
        (py ? "" : "export const ") + name + " = " + value + "\n";
      const load = (name) =>
        py
          ? "from " + name + " import " + name + "\n"
          : "import {" + name + '} from "./' + name + '";\n';
      const delta = n % 2 ? 7 : 3;
      base[amount + "." + ext] = decl(amount, n);
      base[limit + "." + ext] = decl(limit, n + 10);
      a[amount + "." + ext] = decl(amount, n + delta);
      b[limit + "." + ext] = decl(limit, n + 4);
      base[consumer] =
        load(amount) +
        load(limit) +
        (py
          ? "assert " + amount + " <= " + limit
          : "if (" + amount + " > " + limit + ") throw Error()") +
        "\n";
      if (n + delta > n + 4) {
        expected.push(consumer);
        stats.combinedOnly++;
      } else stats.safe++;
    }
    t.branches(base, a, b);
    const r = audit("feature", "main", { cwd: t.cwd, deep: true });
    assert.deepEqual(r.gaps, []);
    assert.equal(r.semantic.skipped, 0);
    assert.deepEqual(r.findings.map((f) => f.file).sort(), expected.sort());
    for (const f of r.findings) {
      assert.equal(f.rule, "source-constraint");
      assert.equal(f.origin, "combined-only");
      assert.equal(f.states.base, "pass");
    }
    t.git("merge", "--no-ff", "--no-edit", "feature");
    assert.equal(t.git("rev-parse", "HEAD^{tree}"), r.tree);
    stats.merges++;
  } finally {
    t.close();
  }
}
console.log(stats);

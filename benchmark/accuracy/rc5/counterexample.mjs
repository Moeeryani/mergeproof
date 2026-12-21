// Two hypothetical external consumers of the exact same original trees.
// No labels or trees change. This is a distinguishability check, not a score.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases } from "../cases.mjs";
import { repo } from "../../fixtures.mjs";

const { original } = JSON.parse(readFileSync(new URL("score.json", import.meta.url)));
const inputs = [...cases()].filter((c) => c.endpoints);
const ambiguous = new Set();
for (const [i, row] of original.rows.entries()) {
  if (row.after.complete) continue;
  const { base, edits, endpoints: [left, , right] } = inputs[i];
  const f = repo();
  try {
    f.branches(base, ...edits);
    const parents = [f.git("rev-parse", "main"), f.git("rev-parse", "feature"), f.git("merge-base", "main", "feature")];
    f.git("merge", "--no-edit", "feature");
    assert.equal(f.git("write-tree"), row.tree);
    const outcomes = (ref) => {
      const data = (file) => JSON.parse(f.git("show", ref + ":" + file));
      const request = data(left), provider = data(right);
      const tooLarge = request.pageSize > provider.maxPageSize;
      return {
        sameServiceRejects: request.service === provider.service && tooLarge,
        externalCallerRejects: tooLarge,
      };
    };
    for (const p of parents) assert.deepEqual(outcomes(p), {
      sameServiceRejects: false, externalCallerRejects: false,
    });
    const result = outcomes(row.tree);
    assert.deepEqual(result, { sameServiceRejects: false, externalCallerRejects: true });
    assert.equal(row.after.verdict, "INCOMPLETE");
    ambiguous.add(row.tree);
    console.log(row.tree, result);
  } finally {
    f.close();
  }
}
assert.equal(ambiguous.size, 4);

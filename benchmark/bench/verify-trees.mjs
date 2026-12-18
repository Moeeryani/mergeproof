import assert from "node:assert/strict";

// Check every base even when the caller did not request a diagnostics file.
export function verifyTrees(recorded, report) {
  assert.match(recorded, /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/, "invalid Git tree");
  assert.equal(report.tree, recorded, "tree mismatch");
  for (const view of report.baseReports ?? [])
    assert.equal(view.tree, recorded, "per-base tree mismatch");
}

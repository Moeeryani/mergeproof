import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
const pins = JSON.parse(readFileSync(new URL("./pins.json", import.meta.url)));
const [root, shard = 0, total = 1] = process.argv.slice(2);
for (const [i, { project, history, updates }] of pins.entries()) {
  if (i % Number(total) !== Number(shard)) continue;
  const cwd = join(root, project.replace("/", "--"));
  for (const [commit, target, source] of [
    ...history,
    ...updates.map((c) => [c, c + "^", c]),
  ]) {
    const actual = commit === source ? undefined : commit;
    const r = audit(source, target, { actual, cwd, deep: true });
    const expected = execFileSync("git", ["rev-parse", commit + "^{tree}"], {
      cwd,
      encoding: "utf8",
    }).trim();
    assert.equal(r.tree, expected);
    console.log(
      JSON.stringify({
        project,
        commit,
        kind: actual ? "merge" : "update",
        conflicts: r.conflicts.length,
        gaps: r.gaps,
        parsed: r.semantic.parsed,
        skipped: r.semantic.skipped,
        skipDetails: r.semantic.skippedFiles,
        findings: r.findings.map((f) => [f.rule, f.file, f.line]),
      }),
    );
  }
}

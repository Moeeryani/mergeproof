import { readFileSync } from "node:fs";
import { join } from "node:path";
import { audit } from "../../../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
const rows = JSON.parse(readFileSync(process.argv[3]));
for (const item of rows) {
  const { project, actual, target, source, kind, tree, expected } = item;
  const cwd = join(process.argv[2], project.replace("/", "--"));
  const r = audit(source, target, {
    actual: kind === "merge" ? actual : undefined,
    cwd,
    deep: true,
  });
  assert.equal(r.tree, tree);
  const found = r.findings
    .filter((f) => f.rule === "package-contract" && f.file === "package.json")
    .map((f) => f.message.split(" ").at(-1))
    .sort();
  console.log(
    JSON.stringify({
      ...item,
      found,
      gaps: r.gaps,
      syntax: r.semantic?.skippedFiles,
      inputs: r.semantic?.nonModules.length,
      diagnostics: r.semantic?.diagnostics.length,
    }),
  );
  if (JSON.stringify(expected) !== JSON.stringify(found)) process.exitCode = 1;
}

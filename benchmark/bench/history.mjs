import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
const projects = JSON.parse(
  readFileSync(new URL("./merges.json", import.meta.url)),
);
const root = resolve(process.argv[2] || "node_modules/.cache/history");
const shard = Number(process.argv[3] || 0),
  n = Number(process.argv[4] || 1);
mkdirSync(root, { recursive: true });
for (const [i, { project, merges }] of projects.entries()) {
  if (i % n !== shard) continue;
  const cwd = join(root, project.replace("/", "--"));
  if (!existsSync(cwd))
    execFileSync("git", [
      "clone",
      "-q",
      "--bare",
      "--no-tags",
      "--single-branch",
      "https://github.com/" + project + ".git",
      cwd,
    ]);
  const rows = [];
  const details = [];
  for (const [actual, target, source] of merges) {
    try {
      const r = audit(source, target, { actual, cwd, deep: true });
      const recorded = execFileSync("git", ["rev-parse", actual + "^{tree}"], {
        cwd,
        encoding: "utf8",
      }).trim();
      if (recorded !== r.tree) throw Error("tree mismatch");
      if (process.argv[5] && r.findings.length)
        details.push({ project, actual, findings: r.findings });
      rows.push([
        actual,
        r.verdict,
        r.conflicts.length,
        r.gaps.length,
        r.semantic?.skipped ?? 0,
        r.findings.map((f) => f.rule),
        r.resolutionDelta?.length ?? null,
      ]);
    } catch (e) {
      rows.push([actual, "error", e.message.split("\n")[0].slice(0, 120)]);
    }
  }
  if (process.argv[5]) {
    mkdirSync(process.argv[5], { recursive: true });
    writeFileSync(join(process.argv[5], project.replace("/", "--") + ".json"),
      JSON.stringify(details) + "\n");
  }
  writeFileSync(
    cwd + ".results.json",
    JSON.stringify({ project, rows }) + "\n",
  );
  console.error(project, rows.length);
}

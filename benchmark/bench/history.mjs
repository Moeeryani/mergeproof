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
      if (process.argv[5]) {
        const views = (r.baseReports ?? [r]).map((view) => {
          if (view.tree !== recorded) throw Error("per-base tree mismatch");
          const inputs = {};
          for (const x of view.semantic?.nonModules ?? [])
            inputs[x.reason] = (inputs[x.reason] ?? 0) + 1;
          return {
            base: view.base,
            parsed: view.semantic?.parsed,
            inputs,
            diagnostics: view.semantic?.diagnostics ?? [],
            legacyPrint: view.semantic?.legacyPrint ?? [],
            gaps: view.gaps,
          };
        });
        if (
          r.findings.length ||
          views.length > 1 ||
          views.some(
            (v) =>
              v.diagnostics.length ||
              Object.keys(v.inputs).length ||
              v.gaps.length,
          )
        )
          details.push({ project, actual, findings: r.findings, views });
      }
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
    writeFileSync(
      join(process.argv[5], project.replace("/", "--") + ".json"),
      JSON.stringify(details) + "\n",
    );
  }
  writeFileSync(
    cwd + ".results.json",
    JSON.stringify({ project, rows }) + "\n",
  );
  console.error(project, rows.length);
}

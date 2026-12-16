// Replay every finding-bearing revision against the local history cache.
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const pins = JSON.parse(readFileSync(new URL("../bench/merges.json", import.meta.url)));
const evidence = readFileSync(new URL("findings.jsonl", import.meta.url), "utf8");
const mirrors = JSON.parse(readFileSync(new URL("mirrors.json", import.meta.url)));
const retired = new Set(mirrors.events.filter(e =>
  e.source === "retired" && e.candidate === "retired"
).map(e => e.actual + "/" + e.file));
let removed = 0;
for (const line of evidence.trim().split("\n")) {
  const { project, actual, v, findings } = JSON.parse(line);
  const [, target, source] = pins.find(p => p.project === project)
    .merges.find(m => m[0] === actual);
  const cwd = resolve(process.argv[2], project.replace("/", "--"));
  const r = audit(source, target, { actual, cwd, deep: true });
  const expected = findings.filter(f =>
    f.rule !== "inferred-equal" || !retired.has(actual + "/" + f.file));
  assert.equal(r.tree, execFileSync("git", ["rev-parse", actual + "^{tree}"],
    { cwd, encoding: "utf8" }).trim());
  assert.equal(r.verdict, v, actual);
  assert.deepEqual(r.findings, expected, actual);
  removed += findings.length - expected.length;
  console.log(project, actual, findings.length, expected.length);
}
assert.equal(removed, mirrors.counts.retired);

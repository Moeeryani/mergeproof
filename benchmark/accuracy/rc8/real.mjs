/** Offline reproducibility sample. No upstream code or runtime probes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const [root, output, ...repos] = process.argv.slice(2);
const pins = [
  ["pallets/click", "656c391b60c93f2cb052967f7e9c66a8d678900d"],
  ["tj/commander.js", "6d7d1143f1a681dae2116f216cf255212a6208f8"],
];
assert.equal(repos.length, pins.length);
const { audit } = await import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")));
const reserved = new Set(readFileSync(new URL("../rc7/pilot.jsonl", import.meta.url), "utf8")
  .trim().split("\n").map(x => JSON.parse(x).merge));
const rows = [];
for (const [i, [project, tip]] of pins.entries()) {
  const cwd = repos[i];
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  assert.equal(git("rev-parse", "--is-shallow-repository"), "false");
  assert.equal(git("rev-parse", "--is-bare-repository"), "true");
  const merges = git("rev-list", "--first-parent", "--min-parents=2", "--max-parents=2",
    "--max-count=20", tip).split("\n");
  assert.equal(merges.length, 20);
  for (const merge of merges) {
    assert(!reserved.has(merge));
    const [target, source, actual] = git("show", "-s", "--format=%P %T", merge).split(" ");
    rows.push({ project, tip, merge, target, source, actual });
  }
}
assert.equal(new Set(rows.map(r => r.merge)).size, 40);
mkdirSync(output);
const save = (file, data) => writeFileSync(resolve(output,file), data, {flag:"wx"});
save("selection.json", JSON.stringify(rows, null, 2));
for (const row of rows) {
  const {source, target, actual, merge, project} = row;
  const cwd = repos[pins.findIndex(([p]) => p === project)];
  const run = () => {
    const r = audit(source, target, {cwd, actual:merge, evidence:true, deep:true, impact:true});
    assert.equal(r.version, "0.4.0-rc.8");
    assert.equal(r.tree, actual);
    assert.equal(r.dirty, false);
    assert.equal(r.recorded, merge);
    return r;
  };
  try {
    const r = run();
    const json = JSON.stringify(r);
    save(merge + ".json.gz", gzipSync(json));
    const repeat = run();
    if (JSON.stringify(repeat) !== json) save(merge + ".repeat.json.gz", gzipSync(JSON.stringify(repeat)));
    assert.deepEqual(repeat, r);
    console.log(JSON.stringify({ ...row, verdict:r.verdict, complete:r.decision.coverage.complete,
      changed:r.changes.length, gaps:r.gaps, conflicts:r.conflicts.length,
      delta:r.resolutionDelta?.length ?? null, comparisons:r.impact?.checks?.length ?? 0,
      findings:r.findings.map(f=>({rule:f.rule,file:f.file,origin:f.origin})),
      digest:createHash("sha256").update(json).digest("hex") }));
  } catch(e) {
    process.exitCode = 1;
    console.log(JSON.stringify({...row,error:String(e).slice(0,300)}));
  }
}

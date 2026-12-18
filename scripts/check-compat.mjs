// Differential replay against an already verified installation of the 0.3 CLI.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { repo, scenario, domains } from "../benchmark/fixtures.mjs";

const [oldRoot, newRoot = "."] = process.argv.slice(2);
if (!oldRoot)
  throw Error(
    "Supply a reviewed 0.3 package root and optionally the candidate package root",
  );
function run(root, f) {
  const cli = resolve(root, "skills/mergeproof/scripts/cli.mjs");
  const result = spawnSync(
    process.execPath,
    [cli, "audit", "feature", "main", "--json"],
    {
      cwd: f.cwd,
      encoding: "utf8",
      timeout: 60000,
    },
  );
  if (result.error) throw result.error;
  assert(result.stdout, result.stderr);
  const r = JSON.parse(result.stdout);
  const {
    base,
    target,
    source,
    tree,
    recorded,
    dirty,
    verdict,
    changes,
    conflicts,
  } = r;
  return {
    version: r.version,
    observation: {
      exit: result.status,
      base,
      target,
      source,
      tree,
      recorded,
      dirty,
      verdict,
      changes,
      conflicts,
      findings: r.findings.map(({ rule, file, level }) => ({
        rule,
        file,
        level,
      })),
      checks: (r.probes ?? []).map(({ id, states }) => ({ id, states })),
    },
  };
}
function compare(f, name) {
  try {
    const before = f.git("rev-parse", "HEAD");
    const old = run(oldRoot, f);
    const candidate = run(newRoot, f);
    assert.match(old.version, /^0\.3\./);
    assert.match(candidate.version, /^0\.4\./);
    assert.deepEqual(candidate.observation, old.observation, name);
    assert.equal(f.git("rev-parse", "HEAD"), before);
    assert.equal(f.git("status", "--porcelain"), "");
    console.log(
      old.version,
      candidate.version,
      name,
      old.observation.verdict,
      old.observation.exit,
    );
  } finally {
    f.close();
  }
}
for (const [name, base, target, source] of [
  ["clean", {}, {}, { "notes.txt": "ok" }],
  [
    "delete",
    { "package.json": { name: "example" } },
    {},
    { "package.json": null },
  ],
  [
    "conflict",
    { "note.txt": "base" },
    { "note.txt": "left" },
    { "note.txt": "right" },
  ],
]) {
  const f = repo();
  try {
    f.branches(base, target, source);
  } catch (error) {
    f.close();
    throw error;
  }
  compare(f, name);
}
for (const domain of domains) {
  for (const i of [0, 8]) compare(scenario(domain, i), domain[0] + "-" + i);
}

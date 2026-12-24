import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, openSync, closeSync, writeSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { build, sha, digest } from "./common.mjs";
import { verify } from "./lock.mjs";
import { score } from "./score.mjs";

async function replay(cases, archive, path) {
  const bytes = readFileSync(archive);
  assert.equal(sha(bytes), digest, "Wrong candidate");
  const root = mkdtempSync(join(tmpdir(), "mp-frozen-"));
  let fd;
  try {
    execFileSync("tar", ["-xzf", "-", "-C", root], { input: bytes });
    const { audit } = await import(pathToFileURL(join(root, "package/skills/mergeproof/scripts/audit.mjs")));
    fd = openSync(path, "wx");
    for (const { id, input, refs } of cases) {
      const { f, refs: actual } = build(input);
      try {
        assert.deepEqual(actual, refs);
        const reports = [false, true].map(reverse => {
          const r = audit(reverse ? refs.target : refs.source, reverse ? refs.source : refs.target,
            { cwd: f.cwd, evidence: true, deep: true, impact: true });
          assert.equal(r.version, "0.4.0-rc.8");
          const { tree, base, source, target, decision, findings, verdict, discovery } = r;
          return { tree, base, source, target, decision, findings, verdict, discovery };
        });
        writeSync(fd, JSON.stringify({ id, candidate: digest, reports }) + "\n");
      } finally { f.close(); }
    }
  } finally {
    if (fd !== undefined) closeSync(fd);
    rmSync(root, { recursive: true, force: true });
  }
}

try {
  const [pin, path, archive, ...extra] = process.argv.slice(2);
  assert(pin && path && !extra.length);
  const cases = verify(pin);
  if (archive) await replay(cases, resolve(archive), path);
  const raw = readFileSync(path);
  const result = score(cases, raw.toString().trim().split("\n").map(JSON.parse));
  console.log(JSON.stringify({ pin, observations: sha(raw), ...result }, null, 2));
  if (!result.meetsTarget) process.exitCode = 1;
} catch (e) {
  console.error(e);
  process.exitCode = 2;
}

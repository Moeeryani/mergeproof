// Additional fixtures, kept separate from the initial tuning set.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { repo } from "../fixtures.mjs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";

const f = repo();
try {
  const source = {}, expected = new Map();
  for (const [i, word] of ["target", "base", "source"].entries())
    writeFileSync(join(f.cwd, String(i)), "prefix\n" + word + "\nsuffix\n");
  for (const width of [8, 13, 24, 35]) {
    let hunk;
    try {
      execFileSync("git", ["merge-file", "--diff3", "-p", "--marker-size=" + width,
        "0", "1", "2"], { cwd: f.cwd, encoding: "utf8" });
      throw Error("missing fixture conflict");
    } catch (e) {
      if (e.status !== 1) throw e;
      hunk = e.stdout;
    }
    for (const ext of ["svelte", "kt", "swift", "c", "h", "yaml", "mjs"]) {
      const name = width + "." + ext;
      source["bad/" + name] = hunk;
      expected.set("bad/" + name, 2);
      source["ok/" + name] = hunk.replace("=".repeat(width), "=".repeat(width - 1));
      source["resolved/" + name] = "prefix\ntarget\nsuffix\n";
    }
  }
  f.branches({}, {}, source);
  const r = audit("feature", "main", { cwd: f.cwd });
  assert.deepEqual(r.gaps, []);
  const found = r.findings.filter(x => x.rule === "committed-conflict");
  assert.equal(found.length, expected.size);
  assert.deepEqual(new Map(found.map(x => [x.file, x.line])), expected);
  console.log(JSON.stringify({ diff3: expected.size, controls: Object.keys(source).length - expected.size }));
} finally {
  f.close();
}

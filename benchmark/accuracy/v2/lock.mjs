import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { sha, read, digest, local } from "./common.mjs";

export function manifest() {
  const files = ["PLAN.md", "common.mjs", "freeze.mjs", "score.mjs", "run.mjs", "lock.mjs",
    "cases.jsonl", "../rc7/pilot.jsonl", "../../fixtures.mjs", "../../mergeproof-bench/score.mjs"];
  const hashes = Object.fromEntries(files.map(name => [name, sha(read(name))]));
  assert.equal(hashes["../rc7/pilot.jsonl"], "7584ec06bebd283440eaf2632b074c201d7543872b2854f6c53244dd8af12180");
  return { candidate: digest, effective: 0.85, recall: 1, hashes };
}

export function verify(pin) {
  const raw = read("lock.json");
  assert.equal(sha(raw), pin, "Untrusted lock");
  assert.deepEqual(JSON.parse(raw), manifest(), "Frozen files changed");
  return read("cases.jsonl").trim().split("\n").map(JSON.parse);
}
if (process.argv[2] === "--create-lock" && process.argv[1]?.endsWith("lock.mjs")) {
  const data = JSON.stringify(manifest(), null, 2) + "\n";
  writeFileSync(local("lock.json"), data, { flag: "wx" });
  console.log(sha(data));
}

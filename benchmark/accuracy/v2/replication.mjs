import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { digest, read, sha } from "./common.mjs";

export const secondPin = "6db43eaffb8dca753da46768ef8a265b82d06608736c75f0506727ac120014b9";

// Reuse the frozen scoring and replay code. Only the archive, authored inputs,
// protocol note and their hashes differ. Never overwrite either study.
export async function materialize(directory) {
  const raw = read("replication/lock.json");
  assert.equal(sha(raw), secondPin);
  const lock = JSON.parse(raw);
  const root = resolve(directory);
  mkdirSync(root);
  const study = join(root, "benchmark/accuracy/v2");
  for (const name of [...Object.keys(lock.hashes), "lock.json", "pilot.mjs",
    "../rc7/intake.mjs", "../../../skills/mergeproof/scripts/cleanup.mjs"]) {
    const path = join(study, name);
    const changed = ["PLAN.md", "freeze.mjs", "cases.jsonl", "lock.json"].includes(name);
    let text = read(changed ? "replication/" + name : name);
    if (name === "common.mjs") text = text.replace(digest, lock.candidate);
    if (lock.hashes[name]) assert.equal(sha(text), lock.hashes[name], name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { flag: "wx" });
  }
  const { verify } = await import(pathToFileURL(join(study, "lock.mjs")));
  return verify(secondPin);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3, "Supply a fresh external directory");
  await materialize(process.argv[2]);
  console.log(secondPin);
}

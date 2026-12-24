import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assessPinned } from "../rc7/intake.mjs";
import { interval } from "../../mergeproof-bench/score.mjs";
import { sha, read, digest } from "./common.mjs";
import { verify } from "./lock.mjs";

const parse = raw => raw.toString().trim().split("\n").map(JSON.parse);
export function pilot(pin, raw, signed, reports) {
  verify(pin);
  const sample = parse(read("../rc7/pilot.jsonl"));
  assert.equal(sample.length, 40);
  assert.equal(new Set(sample.map(r => r.merge)).size, sample.length);
  const labels = parse(raw);
  const labelLock = sha(JSON.stringify([pin, digest, sha(raw), sha(read("pilot.mjs")),
    sha(read("../rc7/intake.mjs"))]));
  const trees = labels.map(row => row.tree).filter(Boolean);
  assert.equal(new Set(trees).size, trees.length, "Repeated reconstructed tree");
  assessPinned(sample, labels, null, digest);
  if (reports === undefined) return { labelLock, status: "awaiting-independent-signoff" };
  assert.equal(signed, labelLock, "Untrusted pilot labels");
  const metrics = assessPinned(sample, labels, parse(reports), digest);
  for (const m of Object.values(metrics)) {
    // Unknown labels cannot be turned into validated negatives or dropped.
    m.workload = interval(m.tp, (m.effective?.total ?? 0) + m.unscored);
    m.meets = m.unscored === 0 && m.workload?.rate >= 0.85 && m.recall?.rate === 1 &&
      m.falseBlockRate?.rate === 0 && (!m.blocking || m.blocking.rate >= 0.98);
  }
  return { labelLock, metrics, meetsTarget: Object.values(metrics).every(m => m.meets),
    productionValidated: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    assert([2, 4].includes(args.length));
    const [pin, path, signed, outcomes] = args;
    const result = pilot(pin, readFileSync(path), signed, outcomes ? readFileSync(outcomes) : undefined);
    console.log(JSON.stringify(result, null, 2));
    if (result.meetsTarget === false) process.exitCode = 1;
  } catch {
    console.error("Invalid inputs. Verify private evidence, ordering, candidate and signed label lock.");
    process.exitCode = 2;
  }
}

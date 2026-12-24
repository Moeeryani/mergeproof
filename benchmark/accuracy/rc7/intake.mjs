// Private pilot intake. The hash commits to the exact assessor file before
// predictions are disclosed. The coordinator must authenticate it separately.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { interval } from "../../mergeproof-bench/score.mjs";

const sha = (raw) => createHash("sha256").update(raw).digest("hex");
const rows = (raw) => raw.toString("utf8").trim().split("\n").map(JSON.parse);
const revision = /^[a-f0-9]{40}$/;
const token = /^[A-Za-z0-9._-]{1,80}$/;
const pin = JSON.parse(readFileSync(new URL("../../../scripts/native-kit/rc7/pins.json", import.meta.url)));
const digest = pin.candidate.sha256;

function fields(row, keys) {
  assert.deepEqual(Object.keys(row).sort(), keys.split(" ").sort(), "Unexpected fields");
}
function valid(value, pattern = token) {
  return typeof value === "string" && pattern.test(value);
}

export function assess(sample, labels, outcomes) {
  return assessPinned(sample, labels, outcomes, digest);
}

// New protocols supply their own independently pinned candidate, never a row value.
export function assessPinned(sample, labels, outcomes, candidate) {
  assert(valid(candidate, /^[0-9a-f]{64}$/));
  assert(sample.length > 0 && labels.length === sample.length);
  assert.equal(new Set(sample.map((r) => r.id)).size, sample.length);
  if (outcomes) assert.equal(outcomes.length, sample.length);
  const groups = new Map();
  for (const [i, { id }] of sample.entries()) {
    const row = labels[i];
    fields(row, "id tree detector label basis repair");
    assert.equal(row.id, id, "Missing, repeated or reordered label");
    assert(valid(row.detector) && valid(row.basis));
    assert(["regression", "safe", "unknown"].includes(row.label));
    assert(valid(row.tree, revision) || (row.tree === null && row.label === "unknown"));
    assert(row.repair === null || (row.label === "regression" && valid(row.repair, revision)));
    if (!outcomes) continue;
    const result = outcomes[i];
    fields(result, "id tree detector candidate signal complete matches evidence");
    assert.equal(result.id, id);
    assert.equal(result.tree, row.tree);
    assert.equal(result.detector, row.detector);
    assert.equal(result.candidate, candidate);
    assert(["none", "review", "block"].includes(result.signal));
    assert.equal(typeof result.complete, "boolean");
    assert.equal(typeof result.matches, "boolean");
    assert(valid(result.evidence));
    const positive = row.label === "regression";
    const hit = result.signal !== "none";
    assert(!result.matches || (positive && hit));
    if (!row.tree) assert(!hit && !result.complete);
    if (!groups.has(row.detector)) groups.set(row.detector, []);
    groups.get(row.detector).push({ ...row, ...result });
  }
  if (!outcomes) return { count: sample.length, candidate: digest };
  return Object.fromEntries([...groups].map(([key, all]) => {
    const scored = all.filter((r) => r.label !== "unknown");
    const count = (fn) => scored.filter(fn).length;
    const tp = count((r) => r.matches);
    const defects = count((r) => r.label === "regression");
    const positives = count((r) => r.signal !== "none");
    const safe = count((r) => r.label === "safe");
    const precision = (signal) => interval(count((r) => r.signal === signal && r.matches),
      count((r) => r.signal === signal));
    return [key, {
      selected: all.length, unscored: all.length - scored.length,
      unscoredAttention: all.filter((r) => r.label === "unknown" && (!r.complete || r.signal !== "none")).length,
      incomplete: count((r) => !r.complete), reportedRepairs: count((r) => r.repair !== null),
      tp, fp: positives - tp, fn: defects - tp,
      verifiedClear: count((r) => r.label === "safe" && r.complete && r.signal === "none"),
      effective: interval(tp, count((r) => r.signal !== "none" || !r.complete)),
      advisory: precision("review"), blocking: precision("block"), recall: interval(tp, defects),
      falseBlockRate: interval(count((r) => r.label === "safe" && r.signal === "block"), safe),
    }];
  }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    assert([1, 3].includes(args.length), "Supply labels, optionally with frozen SHA-256 and outcomes");
    const source = readFileSync(new URL("./pilot.jsonl", import.meta.url), "utf8").replaceAll("\r\n", "\n");
    assert.equal(sha(source), "7584ec06bebd283440eaf2632b074c201d7543872b2854f6c53244dd8af12180");
    const raw = readFileSync(args[0]);
    if (args.length === 3) assert.equal(sha(raw), args[1], "Label lock mismatch");
    const results = assess(rows(source), rows(raw), args.length === 3 ? rows(readFileSync(args[2])) : null);
    console.log(JSON.stringify({ labelSHA256: sha(raw), results }, null, 2));
  } catch (error) {
    console.error("Invalid pilot inputs. Check the signed-off private records and file order.");
    process.exitCode = 2;
  }
}

// Consume the private history stream one comparison at a time. Never emit blobs.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { analyze } from "../../skills/mergeproof/scripts/rules.mjs";
import { discoverRules } from "../../skills/mergeproof/scripts/discover.mjs";

function project(before, after) {
  const files = (key) =>
    new Set(Object.keys(key === "before" ? before : after));
  const read = (key, file) => (key === "before" ? before : after)[file];
  read.optional = read;
  read.preload = () => {};
  const changes = Object.keys(after);
  const report = {
    changes,
    base: "before",
    target: "before",
    source: "after",
    tree: "after",
    targetChanges: [],
    sourceChanges: changes,
    findings: [],
    gaps: [],
    edges: [],
  };
  return { report, files, read, preload: read.preload };
}

function inspectMerge(files, pair) {
  // Use generated paths to isolate the marker predicate from other file heuristics.
  const after = Object.fromEntries(
    files.map(([key, data]) => [key + ".js", data]),
  );
  const before = {};
  if (pair.length) {
    before["package.json"] = pair[0];
    after["package.json"] = pair[1];
  }
  const p = project(before, after);
  analyze(p.report, p.files, p.read);
  assert.deepEqual(p.report.gaps, []);
  const markers = [],
    fields = [];
  for (const f of p.report.findings) {
    if (f.rule === "committed-conflict" && f.file.endsWith(".js"))
      markers.push([f.file.slice(0, -3), f.line]);
    if (f.rule === "package-contract")
      fields.push(f.message.replace(/^Check consumers of /, ""));
  }
  return { markers, fields };
}

function mirror(left, right, field) {
  const obj = ([pkg, lock]) => ({
    "package.json": pkg,
    "package-lock.json": lock,
  });
  const p = project(obj(left), obj(right));
  discoverRules(p.report, p, () => []);
  assert.deepEqual(p.report.gaps, []);
  const ids = new Set(
    p.report.discovery.suggestions
      .filter(
        (s) =>
          s.left.pointer === "/" + field &&
          s.right.pointer === "/packages//" + field &&
          s.right.file === "package-lock.json",
      )
      .map((s) => s.id),
  );
  return p.report.findings.some(
    (f) => f.rule === "inferred-equal" && ids.has(f.id),
  );
}

const pins = JSON.parse(readFileSync(new URL("./pins.json", import.meta.url)));
const seen = new Set();
let index = 0,
  row,
  digest,
  done = false;
for await (const line of createInterface({ input: process.stdin })) {
  assert(!done);
  const x = JSON.parse(line);
  if (x.kind === "project") {
    assert(!row);
    const { kind, ...pin } = x;
    assert.deepEqual(pin, pins[index++]);
    row = { ...pin, merges: [], mirrors: [] };
    digest = createHash("sha256");
  } else if (x.kind === "end") {
    const { kind, ...counts } = x;
    assert.equal(row.merges.length, counts.merges);
    assert.equal(row.mirrors.length, counts.repairs + counts.negatives);
    console.log(
      JSON.stringify({ ...row, counts, sha256: digest.digest("hex") }),
    );
    row = null;
  } else if (x.kind === "complete") {
    assert(
      !row &&
        x.projects === pins.length &&
        index === pins.length &&
        seen.size === x.merges,
    );
    done = true;
  } else {
    digest.update(line + "\n");
    if (x.kind === "merge") {
      assert(!seen.has(x.sha));
      seen.add(x.sha);
      const found = inspectMerge(x.files, x.pair);
      row.merges.push([
        x.sha,
        x.target,
        x.source,
        x.changed,
        x.files.length,
        x.skipped,
        x.markers,
        found.markers,
        x.fields,
        x.fields === null ? null : found.fields,
      ]);
    } else {
      assert.equal(x.kind, "mirror");
      row.mirrors.push([
        x.sha,
        x.baseline,
        x.field,
        x.fix,
        mirror(...x.pair, x.field),
        x.fix ? mirror(x.pair[0], x.repair, x.field) : null,
      ]);
    }
  }
}
assert(done, "Incomplete history stream");

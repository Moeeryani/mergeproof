// Real manifest metadata, hypothetical branches. No project code or settings.
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { discoverRules } from "../../skills/mergeproof/scripts/discover.mjs";
import { evaluate } from "../../skills/mergeproof/scripts/evidence.mjs";
import {
  runner,
  localEnv,
} from "../../skills/mergeproof/scripts/git-session.mjs";
import { removeTemp } from "../../skills/mergeproof/scripts/cleanup.mjs";

const catalog = JSON.parse(
  readFileSync(new URL("./catalog.json", import.meta.url)),
);
const { records, pairs } = catalog;
const [left, right] = ["left.json", "right.json"];
const objects = records.map(
  ([, revision, name, version]) =>
    JSON.stringify({ name, version, revision }) + "\n",
);
function oid(kind, data) {
  return createHash("sha1")
    .update(kind + " " + Buffer.byteLength(data) + "\0")
    .update(data)
    .digest();
}
const blobs = objects.map((text) => oid("blob", text));
const entry = (path) => Buffer.from("100644 " + path + "\0");
const branches = ["a", "b"];
const branch = (side, i) => "refs/heads/" + branches[side] + i;
function setup(git) {
  git("init", "--bare", "--quiet", "--template=", "--object-format=sha1");
  const used = new Set();
  const commit =
    "committer Bench <bench@example.invalid> 946684800 +0000\ndata 5\nbench\n";
  let input = "commit refs/heads/base\nmark :1\n" + commit + "\n";
  for (const pair of pairs)
    for (const side of [0, 1]) {
      const ref = branch(side, pair[side]);
      if (used.has(ref)) continue;
      used.add(ref);
      const text = objects[pair[side]];
      input +=
        "commit " +
        ref +
        "\n" +
        commit +
        "from :1\nM 100644 inline " +
        [left, right][side] +
        "\ndata " +
        Buffer.byteLength(text) +
        "\n" +
        text +
        "\n";
    }
  git.input(input + "done\n", "fast-import", "--quiet");
}

function check([a, b], tree) {
  const expected = oid(
    "tree",
    Buffer.concat([entry(left), blobs[a], entry(right), blobs[b]]),
  ).toString("hex");
  assert.equal(tree, expected);
  const report = {
    base: "base",
    target: "target",
    source: "source",
    tree,
    gaps: [],
    edges: [],
    findings: [],
    changes: [right],
    sourceChanges: [right],
    targetChanges: [left],
    verdict: "REVIEW",
  };
  const files = (ref) =>
    new Set(
      ref === tree
        ? [left, right]
        : ref === "base"
          ? []
          : ref === "target"
            ? [left]
            : [right],
    );
  const read = (ref, f) =>
    files(ref).has(f) ? objects[f === left ? a : b] : undefined;
  read.optional = read;
  discoverRules(report, { files, read, preload() {} }, () => []);
  const result = evaluate(report);
  assert(result.decision.coverage.complete);
  const hits = result.findings.filter(
    (f) => f.rule === "identifier-collision" && f.field === "name",
  );
  assert.equal(hits.length, result.findings.length);
  if (hits.length) assert.equal(result.decision.signals[0].evidence, "E2");
  return [tree, hits.length > 0, result.verdict];
}

const dir = mkdtempSync(join(tmpdir(), "mp-catalog-"));
try {
  const env = Object.fromEntries(
    Object.entries(localEnv()).filter(([k]) => !k.startsWith("GIT_")),
  );
  const git = runner(dir, {
    ...env,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_ALLOW_PROTOCOL: "file",
  });
  setup(git);
  const input = pairs
    .map(([a, b]) => branch(0, a) + " " + branch(1, b) + "\n")
    .join("");
  const trees = git
    .input(input, "merge-tree", "--write-tree", "--stdin", "-z")
    .split("\0\0");
  assert.equal(trees.pop(), "");
  assert.equal(trees.length, pairs.length);
  assert.equal(new Set(trees).size, pairs.length);
  for (const [i, item] of trees.entries()) {
    assert.match(item, /^1\x00[0-9a-f]{40}$/);
    console.log(JSON.stringify(check(pairs[i], item.slice(2))));
  }
} finally {
  removeTemp(dir);
}

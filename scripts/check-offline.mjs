// Run with an installed CLI. Optionally validate every SARIF document against
// a local copy of the 2.1.0 schema using Ajv 6 from the test environment.
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { resolve, join } from "node:path";
import { readFileSync } from "node:fs";
import { repo } from "../benchmark/fixtures.mjs";

const [entry, schema] = process.argv.slice(2);
const cli = resolve(entry);
const load = (file) => JSON.parse(readFileSync(file, "utf8"));
const validate = schema
  ? new (createRequire(import.meta.url)("ajv"))({ allErrors: true }).compile(
      load(schema),
    )
  : null;
const out = repo();
function compare(verdict, code, base, target, source) {
  const f = repo();
  try {
    f.branches(base, target, source);
    const file = (suffix) => join(out.cwd, verdict + suffix);
    const task = spawnSync(
      process.execPath,
      [
        cli,
        "audit",
        "feature",
        "main",
        "--json",
        "--github-preview",
        file(".preview"),
        "--output",
        file(".json"),
        "--html",
        file(".html"),
        "--sarif",
        file(".sarif"),
      ],
      {
        encoding: "utf8",
        cwd: f.cwd,
        env: { ...process.env, GIT_ALLOW_PROTOCOL: "file" },
      },
    );
    assert.equal(task.status, code, task.stderr);
    const r = load(file(".json"));
    assert.deepEqual(JSON.parse(task.stdout), r);
    assert.equal(r.overview.verdict, verdict);
    const doc = load(file(".sarif"));
    if (validate) assert.ok(validate(doc), JSON.stringify(validate.errors));
    assert.equal(doc.runs[0].properties.verdict, verdict);
    const { check, comment } = load(file(".preview"));
    assert.equal(check.head_sha, r.source);
    assert.ok(comment.body.includes(verdict));
    assert.equal(
      check.conclusion,
      {
        PASS: "success",
        REVIEW: "neutral",
        BLOCK: "failure",
        INCOMPLETE: "action_required",
        CONFLICT: "failure",
      }[verdict],
    );
    assert.ok(
      readFileSync(file(".html"), "utf8").includes("MergeProof · " + verdict),
    );
    assert.equal(f.git("status", "--porcelain"), "");
    console.log(verdict, "verified", validate ? "with SARIF schema" : "");
  } finally {
    f.close();
  }
}
try {
  compare("PASS", 0, {}, {}, { "notes.txt": "ok" });
  compare(
    "REVIEW",
    0,
    { "package.json": { name: "test" } },
    {},
    { "package.json": null },
  );
  compare(
    "BLOCK",
    1,
    {
      ".mergeproof.json": {
        rules: [
          {
            id: "price",
            op: "lte",
            left: { file: "price.json", pointer: "/n" },
            right: { file: "max.json", pointer: "/n" },
          },
        ],
      },
      "price.json": { n: 1 },
      "max.json": { n: 3 },
    },
    { "price.json": { n: 3 } },
    { "max.json": { n: 2 } },
  );
  compare("INCOMPLETE", 3, {}, {}, { "partial.ts": "const value =" });
  compare(
    "CONFLICT",
    2,
    { "a #.txt": "base" },
    { "a #.txt": "left" },
    { "a #.txt": "right" },
  );
} finally {
  out.close();
}

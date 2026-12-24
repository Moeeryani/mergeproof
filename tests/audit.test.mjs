import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { repo, scenario, domains } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html } from "../skills/mergeproof/scripts/report.mjs";

const fixture = (t, base, left, right) => {
  const f = repo();
  t.after(f.close);
  f.branches(base, left, right);
  return f;
};
const scan = (f) => audit("feature", "main", { cwd: f.cwd, deep: true });
const cli = (f, ...args) =>
  spawnSync(
    process.execPath,
    [
      fileURLToPath(
        new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
      ),
      "audit",
      "feature",
      "main",
      ...args,
    ],
    { cwd: f.cwd, encoding: "utf8" },
  );
test("clean merge breaks a combined rule without overlapping paths", (t) => {
  const f = scenario(domains[0], 0);
  t.after(f.close);
  const before = f.git("show-ref"),
    r = scan(f);
  assert.equal(r.verdict, "BLOCK");
  assert.equal(r.overlap.length, 0);
  assert.deepEqual(r.probes[0].states, {
    base: "pass",
    target: "pass",
    source: "pass",
    candidate: "mismatch",
  });
  assert.equal(cli(f, "--json").status, 1);
  assert.equal(f.git("show-ref"), before);
  f.git("merge", "--no-edit", "feature");
  const actual = audit("feature", "HEAD^", { cwd: f.cwd, actual: "HEAD" });
  assert.equal(actual.tree, r.tree);
  assert.deepEqual(actual.resolutionDelta, []);
});
test("dirty state excluded, output cannot overwrite", (t) => {
  const f = fixture(t, { a: "x" }, {}, { b: "y" });
  writeFileSync(f.cwd + "/a", "mine");
  assert.equal(scan(f).verdict, "INCOMPLETE");
  assert.equal(cli(f, "--output", "a").status, 3);
  assert.equal(readFileSync(f.cwd + "/a", "utf8"), "mine");
});
test("text conflict with spaces", (t) => {
  const f = fixture(t, { "a b": "1" }, { "a b": "2" }, { "a b": "3" });
  assert.deepEqual(scan(f).conflicts, ["a b"]);
  assert.equal(cli(f).status, 2);
});
test("incoming policy cannot waive a broken contract", (t) => {
  const f = scenario(domains[0], 0);
  t.after(f.close);
  f.git("switch", "feature");
  f.commit("remove", { ".mergeproof.json": null });
  assert.equal(scan(f).verdict, "BLOCK");
});
test("unchanged local import loses its dependency", (t) => {
  const f = fixture(
    t,
    { "main.ts": "import './lib'\n", "lib.ts": "export {}" },
    {},
    { "lib.ts": null },
  );
  assert.equal(scan(f).findings[0].line, 1);
});
test("new migrations share an ordinal", (t) => {
  const f = fixture(
    t,
    { a: "base" },
    { "migrations/001_a.sql": "a" },
    { "migrations/001_b.sql": "b" },
  );
  assert.equal(scan(f).findings[0].rule, "migration-order");
});
test("named and inline nested fields, optional control", (t) => {
  function api(required) {
    const schema = {
      type: "object",
      properties: { note: { type: "string" } },
      required,
    };
    return {
      "openapi.json": {
        components: { schemas: { Order: schema } },
        paths: {
          "/a": {
            post: {
              requestBody: {
                content: {
                  "application/json": {
                    schema: { type: "array", items: schema },
                  },
                },
              },
            },
          },
        },
      },
    };
  }
  assert.equal(
    scan(fixture(t, api([]), {}, api(["note"]))).findings.filter(
      (x) => x.rule === "required-field",
    ).length,
    2,
  );
  assert.equal(scan(fixture(t, api([]), {}, api([]))).findings.length, 0);
});
test("route removal, HTML escaping and stable JSON", (t) => {
  const f = fixture(
    t,
    { "openapi.json": { paths: { "/<script>": { get: {} } } } },
    {},
    { "openapi.json": { paths: {} } },
  );
  const r = scan(f);
  assert.equal(r.verdict, "BLOCK");
  assert(!html(r).includes("<script>"));
  assert.equal(JSON.parse(cli(f, "--deep", "--json").stdout).checks.length, 40);
});
test("bad refs and unrelated recorded commits cannot produce review", (t) => {
  const f = fixture(t, { a: "base" }, {}, { b: "source" });
  assert.throws(() => audit("--help", "main", { cwd: f.cwd }));
  assert.throws(() => audit("feature", "main", { cwd: f.cwd, actual: "main" }));
});
test("package entry points and case collisions are surfaced", (t) => {
  const f = fixture(
    t,
    { "package.json": { main: "one" } },
    { A: "left" },
    { a: "right", "package.json": { main: "two" } },
  );
  assert.deepEqual(
    scan(f)
      .findings.map((i) => i.rule)
      .sort(),
    ["case-collision", "package-contract"],
  );
});
test("a missing pointer is not an equal value", (t) => {
  const f = scenario(domains[0], 9);
  t.after(f.close);
  f.git("switch", "feature");
  f.commit("omit", { "provider.json": {} });
  assert.equal(scan(f).probes[0].states.candidate, "missing");
});

import { pullRequest } from "../skills/mergeproof/scripts/pr.mjs";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
test("PR mode rejects malformed IDs before querying GitHub", () => {
  assert.throws(() => pullRequest("--web"), /numeric/);
});
test(
  "PR mode rejects a moving head",
  (t) => {
    const f = scenario(domains[0], 0);
    t.after(f.close);
    const a = f.git("rev-parse", "main"),
      b = f.git("rev-parse", "feature");
    const cwd = process.cwd();
    const exec = cp.execFileSync;
    let reads = 0;
    try {
      process.chdir(f.cwd);
      cp.execFileSync = (file, args, options) => {
        if (file !== "gh") return exec(file, args, options);
        if (args[0] === "repo") return "owner/repo";
        assert.deepEqual(args.slice(0, 5), ["pr", "view", "42", "--repo", "owner/repo"]);
        return JSON.stringify({ baseRefOid: a, headRefOid: reads++ ? a : b });
      };
      syncBuiltinESMExports();
      const pr = pullRequest("42");
      assert.equal(pr.source, b);
      assert.equal(pr.target, a);
      assert.throws(pr.verify, /changed/);
    } finally {
      process.chdir(cwd);
      cp.execFileSync = exec;
      syncBuiltinESMExports();
    }
  },
);

import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";
test("temporary directory cleanup retries transient locks and surfaces persistent errors", () => {
  const busy = Object.assign(new Error("locked"), { code: "EBUSY" });
  let attempts = 0;
  removeTemp("fixture", () => {
    if (++attempts === 1) throw busy;
  });
  assert.equal(attempts, 2);
  attempts = 0;
  assert.throws(() => removeTemp("fixture", () => {
    attempts++;
    throw busy;
  }), busy);
  assert.equal(attempts, 6);
  assert.throws(() => removeTemp("fixture", () => { throw Error("unexpected"); }), /unexpected/);
});

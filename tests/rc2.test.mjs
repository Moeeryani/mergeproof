import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImages } from "../scripts/runner-images.mjs";
import { repo } from "../benchmark/fixtures.mjs";
import { verifyTrees } from "../benchmark/bench/verify-trees.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { pythonCommand } from "../skills/mergeproof/scripts/python.mjs";
import { runSnapshots } from "../skills/mergeproof/scripts/runtime.mjs";

test("recorded Git trees cover the aggregate and every base without a report file", () => {
  const tree = "a".repeat(40);
  const wrong = { tree: "b".repeat(40) };
  verifyTrees(tree, { tree, baseReports: [{ tree }, { tree }] });
  assert.throws(() => verifyTrees("", { tree: "" }), /invalid Git tree/);
  assert.throws(() => verifyTrees(tree, wrong), /tree mismatch/);
  assert.throws(
    () => verifyTrees(tree, { tree, baseReports: [{ tree }, wrong] }),
    /per-base tree mismatch/,
  );
});

test("optimized Python rejects a changed decision even with matching totals", (t) => {
  const f = repo();
  t.after(f.close);
  const dir = fileURLToPath(new URL("../benchmark/review/alpha1/", import.meta.url));
  const check = () => spawnSync(pythonCommand(), ["-O", join(dir, "verify.py"), f.cwd], {
    encoding: "utf8",
  });
  for (const file of ["decisions.jsonl", "stats.json"])
    copyFileSync(join(dir, file), join(f.cwd, file));
  const good = check();
  assert.equal(good.status, 0, good.stderr);
  const path = join(f.cwd, "decisions.jsonl");
  const lines = readFileSync(path, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const rows = lines.flatMap((p) => p.rows);
  const pass = rows.find((r) => r[2] === "PASS");
  const review = rows.find((r) => r[1] === pass[1] && r[2] === "REVIEW");
  [pass[2], review[2]] = [review[2], pass[2]];
  writeFileSync(path, lines.map((p) => JSON.stringify(p)).join("\n"));
  const bad = check();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Invalid replay at .*expected .*got/);
});

test("discovery reaches late roles and reports a single truncated document", (t) => {
  const padding = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => ["k" + i, i]));
  for (const n of [8191, 8192]) {
    const f = repo();
    t.after(f.close);
    f.branches(
      { "limits.json": { ...padding(n), limit: 108 }, "cart.json": { charge: 100 } },
      { "cart.json": { charge: 106 } },
      { other: "change" },
    );
    const r = audit("feature", "main", { cwd: f.cwd, deep: true, evidence: true });
    assert.equal(r.discovery.skipped, n === 8191 ? 0 : 1);
    assert.equal(r.discovery.suggestions.some((s) => s.right.pointer === "/limit"), n === 8191);
    assert.equal(r.verdict, n === 8191 ? "PASS" : "INCOMPLETE");
  }
});

test("plain runners require immutable reviewed IDs and respect explicit images", (t) => {
  const id = "sha256:" + "a".repeat(64);
  for (const [file, key] of [["cart.cjs", "MP_NODE"], ["cart.py", "MP_UNITTEST"]]) {
    const saved = process.env[key];
    t.after(() => {
      if (saved === undefined) delete process.env[key];
      else process.env[key] = saved;
    });
    // An empty set of refs exercises image selection without contacting Docker.
    const run = (image) => runSnapshots({ tree: () => new Map() }, {}, file, { image });
    delete process.env[key];
    assert.throws(() => run(), new RegExp(key));
    process.env[key] = "unreviewed:latest";
    assert.throws(() => run(), new RegExp(key));
    assert.equal(run(id).image, id);
    process.env[key] = id;
    assert.equal(run().image, id);
  }
});

test("only Jest and Vitest may share a release image", () => {
  const id = (n) => "sha256:" + String(n).repeat(64);
  const env = {
    MP_NODE: id(1), MP_UNITTEST: id(2), MP_JEST: id(3),
    MP_VITEST: id(3), MP_PYTEST: id(4), MP_PHPUNIT: id(5),
  };
  assert.equal([...runnerImages(env)].length, 5);
  assert.equal([...runnerImages({ ...env, MP_VITEST: id(6) })].length, 6);
  assert.throws(() => runnerImages({ ...env, MP_UNITTEST: id(4) }), /distinct/);
  assert.throws(() => runnerImages({ ...env, MP_NODE: id(3) }), /distinct/);
  assert.throws(() => runnerImages({ ...env, MP_UNITTEST: "" }), /MP_UNITTEST/);
});

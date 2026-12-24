import { trackedLink } from "./tracked-link.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  statSync,
  existsSync,
  readdirSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";
import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";
import { scan, scanMany, audit } from "../skills/mergeproof/scripts/audit.mjs";

const cli = fileURLToPath(
  new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
);
function fixture(t) {
  const f = repo();
  t.after(f.close);
  const dir = mkdtempSync(join(tmpdir(), "mp scan "));
  t.after(() => removeTemp(dir));
  const options = { cwd: f.cwd, cacheDir: join(dir, "cache") };
  return {
    ...f,
    dir,
    options,
    run: (opts = {}) => scan("feature", "main", { ...options, ...opts }),
  };
}
function modules(f, n = 8) {
  const files = {
    "package.json": { workspaces: ["packages/*"] },
    "packages/core/package.json": {},
    "packages/ui/package.json": {},
    "packages/core/api.ts": "export function order(){return {price:1}}",
    "packages/core/index.ts": 'export {order as buy} from "./api"',
    "packages/ui/view.ts": "",
    "ignored/vendor/lib.js": "invalid source",
  };
  for (let i = 0; i < n; i++)
    files["packages/background/" + i + ".ts"] = "export const x=" + i;
  f.branches(
    files,
    { "packages/core/api.ts": "export function order(){return {cost:1}}" },
    { "packages/ui/view.ts": 'import {buy} from "../core"; buy().price' },
  );
}
function withoutTiming({ performance, ...rest }) {
  return rest;
}

test("cold and warm scans agree, share snapshot models and rebuild only one changed module", async (t) => {
  const f = fixture(t);
  modules(f);
  const plain = audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  const cold = await f.run(),
    warm = await f.run();
  assert.equal(cold.performance.cache.state, "cold");
  assert.equal(cold.performance.cache.modelMisses, 13);
  assert.equal(cold.performance.cache.shared, 31);
  assert.equal(cold.verdict, "REVIEW");
  assert.equal(cold.tree, plain.tree);
  assert.deepEqual(cold.findings, JSON.parse(JSON.stringify(plain.findings)));
  assert.deepEqual(withoutTiming(warm), withoutTiming(cold));
  assert.equal(warm.performance.cache.modelHits, 13);
  assert.equal(warm.performance.cache.modelMisses, 0);
  assert.equal(warm.performance.cache.graphHits, 1);
  assert.equal(warm.performance.cache.unchanged, true);
  assert.equal(warm.schedule.ignoredScripts, 1);
  assert.ok(warm.schedule.workspace.monorepo);
  assert.deepEqual(warm.schedule.workspace.changed, [
    "packages/core",
    "packages/ui",
  ]);
  assert.ok(
    warm.schedule.workspace.markers.includes("package.json workspaces"),
  );
  f.git("switch", "-q", "feature");
  f.commit("fix", {
    "packages/ui/view.ts": 'import {buy} from "../core"; buy().cost',
  });
  const fixed = await f.run();
  assert.equal(fixed.performance.cache.indexMisses, 1);
  assert.equal(fixed.performance.cache.modelMisses, 1);
  assert.equal(fixed.performance.cache.graphMisses, 1);
  assert.ok(!fixed.findings.some((f) => f.rule === "return-field"));
  assert.notEqual(fixed.tree, cold.tree);
});

test("a transitive consumer survives a three-module budget in a large workspace", async (t) => {
  const f = fixture(t);
  modules(f, 3200);
  const r = await f.run({ maxModules: 3, memoryMb: 128 });
  assert.equal(r.verdict, "INCOMPLETE");
  assert.equal(r.schedule.omitted, 3200);
  assert.equal(r.schedule.changedOmitted, 0);
  assert.equal(r.schedule.connected, 1);
  assert.equal(r.performance.limits.pythonBatch, 133);
  assert.equal(r.decision.coverage.complete, false);
  assert.ok(r.findings.some((item) => item.rule === "return-field"));
  const tiny = await f.run({ maxModules: 1 });
  assert.equal(tiny.schedule.changedOmitted, 1);
  assert.equal(tiny.schedule.omitted, 3202);
  assert.equal(tiny.verdict, "INCOMPLETE");
});

test("large scans require both budgets and preserve exact findings", async (t) => {
  const f = fixture(t);
  modules(f, 3001);
  for (const options of [{ maxModules: 12000, memoryMb: 384 }, { memoryMb: 512 }]) {
    const limited = await f.run(options);
    assert.equal(limited.schedule.omitted, 4);
    assert.equal(limited.verdict, "INCOMPLETE");
  }
  const full = await f.run({ maxModules: 12000, memoryMb: 512 });
  assert.equal(full.performance.limits.modules, 4000);
  assert.equal(full.schedule.selected, 3004);
  assert.equal(full.schedule.omitted, 0);
  assert.equal(full.verdict, "REVIEW");
  assert.deepEqual(full.findings.map((f) => f.rule), ["return-field"]);
  await assert.rejects(f.run({ maxModules: 12001 }), /max-modules/);
});

test("prioritize reverse imports, report capped hints and preserve partial coverage", async (t) => {
  const f = fixture(t);
  const imports = Array.from(
    { length: 130 },
    (_, i) => 'import "./m' + i + '";',
  ).join("\n");
  f.branches(
    {
      "a.ts": "export const a=1",
      "z.ts": 'import {a} from "./a"; export const x=a;',
      "b.ts": "export const n=0;",
      "c.ts": imports,
    },
    { "a.ts": "export const a=2" },
    { "flag.txt": "flag" },
  );
  const r = await f.run({ maxModules: 2 });
  assert.equal(r.schedule.connected, 1);
  assert.equal(r.schedule.truncatedImports, 1);
  assert.equal(r.verdict, "INCOMPLETE");
  assert.ok(r.semantic.impacted.includes("z.ts"));
  assert.ok(r.gaps.some((g) => g.includes("priority index")));
});

test("Python models are shared, invalid syntax remains incomplete on warm runs", async (t) => {
  const f = fixture(t);
  f.branches(
    {
      "calc.py": "def order(x=0): return {'price':x}",
      "shop.py": "",
      "bad.js": "export {",
    },
    { "calc.py": "def order(x): return {'amount':x}" },
    { "shop.py": "from calc import order as buy\nprint(buy()['price'])" },
  );
  const cold = await f.run(),
    warm = await f.run();
  assert.equal(cold.verdict, "INCOMPLETE");
  assert.equal(warm.performance.cache.modelHits, 4);
  assert.equal(warm.performance.cache.modelMisses, 1);
  assert.equal(warm.semantic.skipped, 1);
  assert.ok(warm.findings.some((x) => x.rule === "return-field"));
  assert.deepEqual(withoutTiming(warm), withoutTiming(cold));
});

test("cache corruption is recoverable, storage is private and never lives in a worktree", async (t) => {
  const f = fixture(t);
  modules(f);
  const cold = await f.run();
  const file = join(f.options.cacheDir, "mergeproof-v1.json");
  if (process.platform !== "win32") {
    assert.equal(statSync(file).mode & 0o077, 0);
    assert.equal(statSync(f.options.cacheDir).mode & 0o077, 0);
  }
  writeFileSync(file, "truncated");
  const r = await f.run();
  assert.deepEqual(withoutTiming(r), withoutTiming(cold));
  assert.equal(r.performance.cache.state, "rebuilt");
  const inside = join(f.cwd, "cache");
  const refused = await f.run({ cacheDir: inside });
  assert.equal(refused.verdict, "INCOMPLETE");
  assert.match(refused.gaps[0], /outside/);
  assert.equal(existsSync(inside), false);
  if (process.platform !== "win32") {
    symlinkSync(f.options.cacheDir, join(f.dir, "link"));
    const blocked = await f.run({ cacheDir: join(f.dir, "link") });
    assert.equal(blocked.performance.status, "failed");
  }
});

test("recalculate dirty status and preserve confirmed blocks regardless of cache hits", async (t) => {
  const f = fixture(t);
  f.branches(
    {
      ".mergeproof.json": {
        rules: [
          {
            id: "cap",
            op: "lte",
            left: { file: "a.json", pointer: "" },
            right: { file: "b.json", pointer: "" },
          },
        ],
      },
      "a.json": 100,
      "b.json": 108,
    },
    { "a.json": 106 },
    { "b.json": 102 },
  );
  const cold = await f.run();
  assert.equal(cold.verdict, "BLOCK");
  writeFileSync(join(f.cwd, "untracked"), "notes");
  const warm = await f.run();
  assert.equal(warm.verdict, "BLOCK");
  assert.equal(warm.dirty, true);
  assert.equal(warm.decision.coverage.complete, false);
  assert.deepEqual(warm.findings, cold.findings);
});

test("pre-cancelled, interrupted and timed out scans never replace a good cache", async (t) => {
  const f = fixture(t);
  modules(f, 100);
  await f.run();
  const file = join(f.options.cacheDir, "mergeproof-v1.json"),
    before = readFileSync(file);
  const cancelled = await f.run({ signal: AbortSignal.abort() });
  assert.equal(cancelled.performance.status, "cancelled");
  const controller = new AbortController();
  const work = f.run({ signal: controller.signal });
  setTimeout(() => controller.abort(), 20);
  const r = await work;
  assert.equal(r.performance.status, "cancelled");
  assert.equal(r.verdict, "INCOMPLETE");
  const timed = await f.run({ timeoutMs: 1 });
  assert.equal(timed.performance.status, "timeout");
  assert.equal(timed.verdict, "INCOMPLETE");
  assert.deepEqual(before, readFileSync(file));
  assert.deepEqual(readdirSync(f.options.cacheDir), ["mergeproof-v1.json"]);
});

test("bounded batches preserve input order and isolate failures and cancellations", async (t) => {
  const f = fixture(t);
  modules(f);
  const pairs = [
    ["feature", "main"],
    ["missing", "main"],
    ["main", "feature"],
  ];
  const reports = await scanMany(pairs, { ...f.options, workers: 2 });
  assert.equal(reports[0].source, f.git("rev-parse", "feature"));
  assert.equal(reports[1].verdict, "INCOMPLETE");
  assert.equal(reports[2].source, f.git("rev-parse", "main"));
  assert.ok(reports.every((r) => r.performance.limits.workerLimit <= 4));
  const cancelled = await scanMany(pairs, {
    cwd: f.cwd,
    signal: AbortSignal.abort(),
  });
  assert.ok(cancelled.every((r) => r.performance.status === "cancelled"));
  await assert.rejects(scanMany(pairs, { workers: 5 }), /workers/);
  await assert.rejects(scanMany(Array(65).fill(pairs[0])), /64/);
});

test("CLI defaults to ephemeral storage, enforces budgets and refuses runtime options", async (t) => {
  const f = fixture(t);
  modules(f);
  const run = (...args) =>
    spawnSync(process.execPath, [cli, ...args], {
      cwd: f.cwd,
      encoding: "utf8",
      env: { ...process.env, TMPDIR: f.dir, TEMP: f.dir, TMP: f.dir },
    });
  const args = ["scan", "feature", "main"];
  const output = join(f.dir, "result.json");
  const result = run(...args, "--output", output);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Cache disabled/);
  assert.equal(
    JSON.parse(readFileSync(output)).performance.status,
    "completed",
  );
  assert.equal(run(...args, "--output", output).status, 3);
  const timed = run(...args, "--timeout-ms", "1", "--json");
  assert.equal(timed.status, 3);
  assert.equal(JSON.parse(timed.stdout).performance.status, "timeout");
  assert.deepEqual(readdirSync(f.dir), ["result.json"]);
  for (const flags of [
    ["--check", "test.cjs"],
    ["--max-modules", "0"],
    ["--memory-mb", "32"],
    ["--timeout-ms", "-1"],
  ])
    assert.equal(run(...args, ...flags).status, 3);
  assert.equal(run("audit", "feature", "main", "--cache-dir", f.dir).status, 3);
  await assert.rejects(f.run({ check: "x" }), /Unsupported/);
});

test("conflicts keep their verdict and missing refs cannot return a stale result", async (t) => {
  const f = fixture(t);
  f.branches({ x: "0" }, { x: "1" }, { x: "2" });
  const result = await f.run();
  assert.equal(result.verdict, "CONFLICT");
  assert.deepEqual(result.conflicts, ["x"]);
  const bad = await scan("absent", "main", f.options);
  assert.equal(bad.performance.status, "failed");
  assert.equal(bad.verdict, "INCOMPLETE");
});

test("moving a consumer re-resolves identical import text against its new directory", async (t) => {
  const f = fixture(t);
  const use = 'import {order} from "./api"; order().price';
  f.branches(
    {
      "a/api.ts": "export function order(){return {price:1}}",
      "b/api.ts": "export function order(){return {price:2}}",
    },
    { "a/api.ts": "export function order(){return {cost:1}}" },
    { "a/use.ts": use },
  );
  const first = await f.run();
  assert.ok(first.findings.some((x) => x.rule === "return-field"));
  f.git("switch", "-q", "feature");
  f.commit("move", { "a/use.ts": null, "b/use.ts": use });
  const moved = await f.run();
  assert.equal(moved.performance.cache.modelMisses, 0);
  assert.equal(moved.performance.cache.graphMisses, 1);
  assert.ok(
    moved.edges.some((x) => x.from === "b/use.ts" && x.to === "b/api.ts"),
  );
  assert.ok(!moved.findings.some((x) => x.rule === "return-field"));
});

test(
  "identical link text cannot cache a changed destination",
  async (t) => {
    const f = fixture(t);
    trackedLink(f, "settings.js", "config.txt");
    f.branches(
      {
        "config.txt": "export const cap=5;",
        "a.js": "export const charge=1;",
        "check.js":
          "import {charge} from './a';import {cap} from './settings';if(charge>cap)throw Error()",
      },
      { "a.js": "export const charge=4;" },
      { "config.txt": "export const cap=3;" },
    );
    const first = await f.run();
    assert.ok(first.findings.some((x) => x.rule === "source-constraint"));
    f.git("switch", "-q", "feature");
    f.commit("fix", { "config.txt": "export const cap=6;" });
    const fixed = await f.run();
    assert.equal(fixed.performance.cache.modelMisses, 4);
    assert.equal(fixed.verdict, "PASS");
  },
);

test("unchanged parser output does not carry over a previous contract policy", async (t) => {
  const f = fixture(t);
  const rule = {
    id: "cap",
    op: "lte",
    left: { file: "a.json", pointer: "" },
    right: { file: "b.json", pointer: "" },
  };
  f.branches(
    {
      ".mergeproof.json": { rules: [rule] },
      "a.json": 2,
      "b.json": 10,
      "app.ts": "export const a=2;",
    },
    { "a.json": 8 },
    { "b.json": 5 },
  );
  const first = await f.run();
  assert.equal(first.verdict, "BLOCK");
  f.commit("target rule", {
    ".mergeproof.json": { rules: [{ ...rule, op: "different" }] },
  });
  const second = await f.run();
  assert.equal(second.performance.cache.modelMisses, 0);
  assert.equal(second.verdict, "PASS");
});

test(
  "refuse a cache symlink and leave the destination untouched",
  async (t) => {
    const f = fixture(t);
    modules(f);
    const file = join(f.dir, "target");
    writeFileSync(file, "must remain unchanged");
    try {
      symlinkSync(file, join(f.dir, "mergeproof-v1.json"));
    } catch (error) {
      if (process.platform === "win32" && error.code === "EPERM")
        return t.skip("File symlink permission unavailable");
      throw error;
    }
    const r = await f.run({ cacheDir: f.dir });
    assert.equal(r.performance.status, "failed");
    assert.equal(readFileSync(file, "utf8"), "must remain unchanged");
  },
);

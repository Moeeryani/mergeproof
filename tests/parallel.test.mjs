import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";
import { checkout } from "../benchmark/parallel.mjs";
import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";
import {
  matrix,
  stack,
  worktrees,
  watch,
} from "../skills/mergeproof/scripts/audit.mjs";

const cli = fileURLToPath(
  new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
);
const run = (cwd, ...args) =>
  spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
function fixture(t) {
  const f = repo();
  t.after(f.close);
  return f;
}
function linked(t, f, branch = "other") {
  const dir = mkdtempSync(join(tmpdir(), "mp parallel "));
  t.after(() => removeTemp(dir));
  const path = join(dir, "agent changes");
  f.git(
    "worktree",
    "add",
    "-q",
    ...(branch ? ["-b", branch] : ["--detach"]),
    path,
    "main",
  );
  return path;
}
const policy = {
  rules: [
    {
      id: "cap",
      op: "lte",
      left: { file: "charge.json", pointer: "/n" },
      right: { file: "limit.json", pointer: "/n" },
    },
  ],
};
const base = {
  ".mergeproof.json": policy,
  "charge.json": { n: 10 },
  "limit.json": { n: 20 },
};
function branch(f, ref, files, from = "main") {
  f.git("switch", "-qc", ref, from);
  f.commit(ref, files);
  f.git("switch", "-q", "main");
}
const save = (path, file, data) =>
  writeFileSync(join(path, file), JSON.stringify(data) + "\n");
const preserved = (f, ...others) => [
  f.git("show-ref"),
  f.git("count-objects", "-v"),
  f.git("worktree", "list", "--porcelain"),
  ...[f.cwd, ...others].map((dir) =>
    readFileSync(
      f.git(
        "-C",
        dir,
        "rev-parse",
        "--path-format=absolute",
        "--git-path",
        "index",
      ),
    ),
  ),
];

test("all six pairs pass but all six three-way orders violate the original contract", (t) => {
  const f = fixture(t),
    refs = checkout(f);
  const state = preserved(f);
  const r = matrix(refs, { cwd: f.cwd, maxSize: 3 });
  assert.deepEqual(preserved(f), state);
  assert.equal(r.verdict, "BLOCK");
  assert.equal(r.testedOrders, 12);
  assert.equal(r.steps.length, 15);
  assert.deepEqual(r.interactions[0], {
    refs: ["price", "units"],
    overlap: ["order.json"],
    shared: ["provider.json"],
  });
  for (const c of r.combinations) {
    assert.equal(c.differentTrees, false);
    assert.deepEqual(c.untested, []);
    assert.equal(c.orders.length, c.refs.length === 2 ? 2 : 6);
    if (c.refs.length === 3) assert.equal(c.recommended, null);
    for (const o of c.orders) {
      assert.equal(o.verdict, c.refs.length === 3 ? "BLOCK" : "PASS");
      if (c.refs.length === 3)
        assert.equal(
          r.steps[o.steps.at(-1) - 1].findings[0].attribution,
          "merge-induced",
        );
    }
  }
  for (const ref of refs) f.git("merge", "--no-edit", ref);
  assert.equal(
    f.git("rev-parse", "HEAD^{tree}"),
    r.combinations.at(-1).orders[0].tree,
  );
});

test("matrix separates larger sets, skipped orders and the selected scope", (t) => {
  const f = fixture(t),
    refs = checkout(f);
  const output = join(f.cwd, "matrix.json");
  const result = run(
    f.cwd,
    "matrix",
    ...refs,
    "--limit",
    "3",
    "--output",
    output,
  );
  assert.equal(result.status, 3, result.stderr);
  assert.match(result.stdout, /3 orders tried · 3 untested/);
  const r = JSON.parse(readFileSync(output, "utf8"));
  assert.equal(r.verdict, "INCOMPLETE");
  assert.deepEqual(r.excluded, [refs]);
  assert.ok(
    r.combinations.every(
      (c) => c.orders.length === 1 && c.untested.length === 1,
    ),
  );
  const limited = matrix(refs, { cwd: f.cwd, limit: 1, maxSize: 3 });
  assert.equal(limited.untestedOrders, 11);
  assert.deepEqual(limited.combinations.at(-1).untested[0], refs);
  assert.equal(limited.combinations.at(-1).recommended, null);
  assert.equal(run(f.cwd, "stack", "cap", "--output", output).status, 3);
  assert.equal(JSON.parse(readFileSync(output)).mode, "matrix");
});

test("an unsafe intermediate state blocks a stack even when the final trees agree", (t) => {
  const f = fixture(t);
  f.commit("base", base);
  branch(f, "charge", { "charge.json": { n: 25 } });
  branch(f, "raise", { "limit.json": { n: 30 } });
  const r = stack(["charge", "raise"], { cwd: f.cwd });
  const [group] = r.combinations;
  assert.equal(r.verdict, "BLOCK");
  assert.deepEqual(
    r.requested.steps.map((id) => r.steps[id - 1].verdict),
    ["BLOCK", "PASS"],
  );
  assert.equal(group.differentTrees, false);
  assert.deepEqual(group.recommended, ["raise", "charge"]);
  assert.equal(group.orders[1].verdict, "PASS");
  assert.equal(stack(group.recommended, { cwd: f.cwd }).verdict, "PASS");
});

test("resolve local PRs, preserve ancestry and flag a reversed stack", (t) => {
  const f = fixture(t);
  f.commit("base", base);
  branch(f, "one", { "a.txt": "a" });
  branch(f, "two", { "b.txt": "b" }, "one");
  branch(f, "three", { "c.txt": "c" }, "two");
  f.git("update-ref", "refs/pull/7/head", f.git("rev-parse", "one"));
  const task = run(
    f.cwd,
    "stack",
    "three",
    "two",
    "pr:7",
    "--target",
    "main",
    "--limit",
    "2",
    "--json",
  );
  assert.equal(task.status, 3, task.stderr);
  const r = JSON.parse(task.stdout);
  assert.equal(r.requested.verdict, "INCOMPLETE");
  assert.equal(r.requested.inversions.length, 3);
  assert.equal(r.combinations[0].recommended, null);
  assert.ok(r.steps.some(step => step.gaps.some(g => g.includes("No applicable impact"))));
  assert.equal(r.untestedOrders, 4);
  assert.throws(() => stack(["pr:8"], { cwd: f.cwd }), /Fetch/);
  assert.throws(() => matrix(["one", "pr:7"], { cwd: f.cwd }), /same commit/);
});

test("target policy is retained after a source removes it", (t) => {
  const f = fixture(t);
  f.commit("base", base);
  branch(f, "drop", { ".mergeproof.json": null });
  branch(f, "raise", { "charge.json": { n: 25 } });
  const r = stack(["drop", "raise"], { cwd: f.cwd });
  assert.equal(r.steps[0].verdict, "INCOMPLETE");
  assert.equal(r.steps[1].verdict, "BLOCK");
  assert.equal(r.steps[1].findings[0].rule, "cap");
  assert.equal(r.combinations[0].recommended, null);
});

test("a conflict stops its order and explains which revisions could not be checked", (t) => {
  const f = fixture(t);
  f.commit("base", { x: "0" });
  branch(f, "one", { x: "1" });
  branch(f, "two", { x: "2" });
  branch(f, "three", { y: "3" });
  const r = stack(["one", "two", "three"], { cwd: f.cwd, limit: 1 });
  assert.equal(r.verdict, "CONFLICT");
  assert.deepEqual(r.steps[1].conflicts, ["x"]);
  assert.deepEqual(r.requested.unattempted, ["three"]);
  assert.equal(r.skippedSteps, 1);
  assert.equal(r.requested.tree, null);
  assert.equal(r.combinations[0].recommended, null);
});

test("simultaneous edits use final working files and preserve both indexes, refs and objects", (t) => {
  const f = fixture(t);
  f.commit("base", base);
  const other = linked(t, f);
  f.git("worktree", "lock", other);
  save(f.cwd, "charge.json", { n: 11 });
  f.git("add", "charge.json");
  save(f.cwd, "charge.json", { n: 16 });
  save(other, "limit.json", { n: 12 });
  const state = preserved(f, other);
  const r = worktrees({ cwd: other, target: "main" });
  assert.deepEqual(preserved(f, other), state);
  assert.equal(r.verdict, "BLOCK", JSON.stringify(r.gaps));
  assert.equal(r.testedOrders, 4);
  assert.deepEqual(r.worktrees[0].staged, ["charge.json"]);
  assert.deepEqual(r.worktrees[0].unstaged, ["charge.json"]);
  assert.equal(r.worktrees[1].locked, true);
  assert.deepEqual(r.interactions, [
    { refs: ["main", "other"], overlap: [], shared: ["limit.json"] },
  ]);
  assert.equal(r.steps.at(-1).findings[0].attribution, "merge-induced");
  assert.equal(JSON.parse(f.git("show", ":charge.json")).n, 11);
  assert.equal(JSON.parse(readFileSync(join(f.cwd, "charge.json"))).n, 16);
});

test("untracked files require opt-in, respect ignores and include detached worktrees", (t) => {
  const f = fixture(t);
  f.commit("base", { ".gitignore": "secret*\n", x: "x" });
  const other = linked(t, f, null);
  writeFileSync(join(other, "secret-key"), "hidden");
  writeFileSync(join(other, "new file.txt"), "private text");
  const a = run(f.cwd, "worktrees", "--json");
  assert.equal(a.status, 3, a.stderr);
  const r = JSON.parse(a.stdout);
  assert.equal(r.worktrees[1].detached, true);
  assert.deepEqual(r.worktrees[1].untracked, ["new file.txt"]);
  assert.equal(r.inputs.length, 0);
  const b = worktrees({ cwd: f.cwd, includeUntracked: true });
  assert.equal(b.verdict, "INCOMPLETE", JSON.stringify(b.gaps));
  assert.ok(b.steps.some(step => step.gaps.some(g => g.includes("No applicable impact"))));
  assert.deepEqual(b.inputs[0].changed, ["new file.txt"]);
  assert.doesNotMatch(JSON.stringify(b), /secret-key|private text/);
});

test("staged deletions and changes with configured filters are captured without running them", (t) => {
  const f = fixture(t);
  f.commit("base", {
    "x.txt": "old",
    "y.txt": "old",
    ".gitattributes": "x.txt filter=unsafe\n",
  });
  f.git("rm", "y.txt");
  f.git("config", "filter.unsafe.clean", "touch FILTER_RAN && cat");
  writeFileSync(join(f.cwd, "x.txt"), "changed");
  const r = worktrees({ cwd: f.cwd });
  assert.equal(existsSync(join(f.cwd, "FILTER_RAN")), false);
  assert.deepEqual(r.inputs[0].changed, ["x.txt", "y.txt"]);
  assert.deepEqual(r.worktrees[0].staged, ["y.txt"]);
  assert.deepEqual(r.worktrees[0].unstaged, ["x.txt"]);
});

test("unsupported indexes, oversize files and links leave explicit gaps", (t) => {
  const f = fixture(t);
  f.commit("base", { x: "old" });
  f.git("update-index", "--assume-unchanged", "x");
  const read = () => worktrees({ cwd: f.cwd, includeUntracked: true });
  assert.match(read().gaps[0], /assumed-unchanged/);
  f.git("update-index", "--no-assume-unchanged", "x");
  writeFileSync(join(f.cwd, "x"), Buffer.alloc(4000001));
  assert.match(read().gaps[0], /byte limit/);
  if (process.platform !== "win32") {
    writeFileSync(join(f.cwd, "x"), "old");
    symlinkSync("x", join(f.cwd, "link"));
    assert.match(read().gaps[0], /regular file/);
  }
});

test("watch observes edits to the same path, unchanged samples, cancellation and NDJSON", async (t) => {
  const f = fixture(t);
  f.commit("base", base);
  const controller = new AbortController();
  save(f.cwd, "charge.json", { n: 11 });
  const it = watch({ cwd: f.cwd, interval: 100, signal: controller.signal });
  assert.equal((await it.next()).value.verdict, "PASS");
  save(f.cwd, "charge.json", { n: 22 });
  const second = (await it.next()).value;
  assert.equal(second.changed, true);
  assert.equal(second.verdict, "BLOCK");
  assert.equal((await it.next()).value.changed, false);
  controller.abort();
  assert.equal((await it.next()).done, true);
  const result = run(
    f.cwd,
    "watch",
    "--count",
    "2",
    "--interval",
    "100",
    "--json",
  );
  assert.equal(result.status, 1, result.stderr);
  const samples = result.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    samples.map((x) => [x.mode, x.cycle, x.changed]),
    [
      ["watch", 1, true],
      ["watch", 2, false],
    ],
  );
  assert.match(run(f.cwd, "watch", "--once").stdout, /sample 1/);
});

test("reject invalid budgets, revisions, flags and unsupported execution", async (t) => {
  const f = fixture(t);
  f.commit("base", base);
  const cwd = f.cwd;
  assert.throws(() => matrix(["x"], { cwd }), /distinct/);
  assert.throws(
    () => stack(["a", "b", "c", "d", "e", "f", "g"], { cwd }),
    /distinct/,
  );
  assert.throws(() => stack(["HEAD"], { cwd, limit: 129 }), /limit/);
  assert.throws(() => matrix(["a", "b"], { cwd, maxSize: 7 }), /max-size/);
  assert.throws(
    () => stack(["HEAD"], { cwd, includeUntracked: true }),
    /Untracked/,
  );
  await assert.rejects(watch({ cwd, interval: 1 }).next(), /interval/);
  await assert.rejects(watch({ cwd, count: 0 }).next(), /count/);
  for (const a of [
    ["matrix", "main", "HEAD", "--check", "x"],
    ["watch", "--count", "1", "--once"],
    ["worktrees", "--limit", "0"],
    ["audit", "--once"],
  ])
    assert.equal(run(cwd, ...a).status, 3);
});

test("shared transitive dependencies can connect disjoint agent edits", (t) => {
  const f = fixture(t);
  f.commit("base", {
    "common.ts": "export const price=4;",
    "bridge.ts": "import {price} from './common'; export const total=price*2;",
    "a.ts": "import {total} from './bridge'; export const a=total;",
    "b.ts": "import {price} from './common'; export const b=price;",
  });
  const other = linked(t, f);
  writeFileSync(
    join(f.cwd, "a.ts"),
    "import {total} from './bridge'; export const a=total+1;",
  );
  writeFileSync(
    join(other, "b.ts"),
    "import {price} from './common'; export const b=price+2;",
  );
  const r = worktrees({ cwd: f.cwd });
  assert.deepEqual(r.interactions, [
    { refs: ["main", "other"], overlap: [], shared: ["common.ts"] },
  ]);
});

test("equivalent edits followed by a revert can produce two different clean trees", (t) => {
  const f = fixture(t);
  f.commit("base", { x: "base" });
  branch(f, "first", { x: "change" });
  branch(f, "second", { x: "change" });
  branch(f, "revert", { x: "base" }, "first");
  const r = stack(["first", "second", "revert"], { cwd: f.cwd });
  assert.equal(r.combinations[0].differentTrees, true);
  assert.equal(r.combinations[0].recommended, null);
  assert.equal(r.verdict, "INCOMPLETE");
  assert.ok(r.steps.some(step => step.gaps.some(g => g.includes("No applicable impact"))));
});

test("a covered reversed stack still recommends the verified ancestry order", (t) => {
  const f = fixture(t);
  f.commit("base", base);
  branch(f, "one", { "charge.json": { n: 11 } });
  branch(f, "two", { "limit.json": { n: 19 } }, "one");
  branch(f, "three", { "charge.json": { n: 12 } }, "two");
  f.git("update-ref", "refs/pull/7/head", f.git("rev-parse", "one"));
  const r = stack(["three", "two", "pr:7"], { cwd: f.cwd, target: "main", limit: 2 });
  assert.equal(r.requested.verdict, "REVIEW");
  assert.equal(r.requested.inversions.length, 3);
  assert.deepEqual(r.combinations[0].recommended, ["pr:7", "two", "three"]);
});

test("unrelated history is incomplete and no simulation is suggested", (t) => {
  const f = fixture(t);
  f.commit("base", { x: "base" });
  f.git("switch", "--orphan", "new");
  f.commit("isolated", { y: "other" });
  const r = stack(["new"], { cwd: f.cwd, target: "main" });
  assert.equal(r.verdict, "INCOMPLETE");
  assert.match(r.gaps[0], /merge base/);
  assert.equal(r.combinations[0].recommended, null);
});

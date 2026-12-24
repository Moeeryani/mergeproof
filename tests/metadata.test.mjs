import test from "node:test";
import assert from "node:assert/strict";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { repo } from "../benchmark/fixtures.mjs";
import { snapshots } from "../skills/mergeproof/scripts/objects.mjs";
import { withRepository } from "../skills/mergeproof/scripts/git-session.mjs";

test("small tree metadata is batched without spending the blob budget on unread paths", t => {
  const f = repo();
  t.after(f.close);
  f.commit("base", { a: "abc", b: "def", c: "xyz", huge: "a".repeat(8192) });
  const exec = cp.execFileSync;
  const calls = [];
  try {
    cp.execFileSync = (cmd, args, options) => {
      if (cmd === "git" || cmd.endsWith("\\git.exe")) calls.push(args);
      return exec(cmd, args, options);
    };
    syncBuiltinESMExports();
    withRepository(f.cwd, ({ git, temp, env, pin, bare }) => {
      const oid = pin("HEAD");
      const store = snapshots(git, temp, env, { gaps: [] }, 6);
      assert.equal(store.read(oid, "a"), "abc");
      assert.equal(store.read(oid, "b"), "def");
      assert.throws(() => store.read(oid, "c"), /budget exhausted/);
      assert.equal(calls.filter(a => a.includes("--batch-check")).length, 1);
      assert.equal(calls.filter(a => a.includes("--batch")).length, 2);
      assert.equal(calls.filter(a => a.includes("rev-parse") && !a.includes("--verify")).length, 1);
      assert.equal(bare, false);
    });
  } finally {
    cp.execFileSync = exec;
    syncBuiltinESMExports();
  }
});

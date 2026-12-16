import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve, join } from "node:path";
import { readFileSync, symlinkSync } from "node:fs";
import { repo } from "../benchmark/fixtures.mjs";
import { parseDocument } from "../skills/mergeproof/scripts/vendor/yaml.mjs";
test("MCP stdio advertises static tools only and rejects execution or directory overrides", (ctx) => {
  const t = repo();
  ctx.after(t.close);
  t.branches(
    { "a.js": "export const a=1" },
    { "a.js": "export const a=2" },
    { "b.js": 'import {a} from "./a"' },
  );
  const args = { source: "feature", target: "main" };
  const requests = [
    ["initialize", { protocolVersion: "2025-06-18" }],
    ["tools/list"],
    ...["audit", "graph"].map((name) => [
      "tools/call",
      { name, arguments: args },
    ]),
    ...["cwd", "check", "image"].map((key) => [
      "tools/call",
      { name: "audit", arguments: { ...args, [key]: "bad" } },
    ]),
  ];
  const input =
    requests
      .map(([method, params], id) =>
        JSON.stringify({ jsonrpc: "2.0", id, method, params }),
      )
      .join("\n") + "\n";
  const task = spawnSync(
    process.execPath,
    [resolve("skills/mergeproof/scripts/mcp.mjs")],
    { cwd: t.cwd, input, encoding: "utf8" },
  );
  assert.equal(task.status, 0, task.stderr);
  const results = task.stdout.trim().split("\n").map(JSON.parse);
  assert.equal(results[0].result.protocolVersion, "2025-06-18");
  assert.equal(results[1].result.tools.length, 3);
  assert.match(results[2].result.content[0].text, /MergeProof/);
  assert.match(results[3].result.content[0].text, /digraph/);
  for (const row of results.slice(4)) assert.equal(row.error.code, -32602);
});
test(
  "composite action reports locally and preserves conflict exit code",
  { skip: process.platform === "win32" },
  (ctx) => {
    const t = repo(),
      temp = repo();
    ctx.after(t.close);
    ctx.after(temp.close);
    t.branches({ file: "a" }, { file: "b" }, { file: "c" });
    const action = parseDocument(readFileSync("action.yml", "utf8")).toJS();
    const summary = join(temp.cwd, "review.md");
    const task = spawnSync("bash", ["-c", action.runs.steps[0].run], {
      cwd: t.cwd,
      env: {
        ...process.env,
        MP_SOURCE: "feature",
        MP_TARGET: "main",
        RUNNER_TEMP: temp.cwd,
        GITHUB_STEP_SUMMARY: summary,
        GITHUB_ACTION_PATH: process.cwd(),
      },
      encoding: "utf8",
    });
    assert.equal(task.status, 2, task.stderr);
    assert.match(readFileSync(summary, "utf8"), /CONFLICT/);
  },
);
import { review, launcher } from "../integrations/vscode/extension.cjs";
test("editor refuses untrusted workspaces and uses a fixed command on a trusted project", () => {
  const workspace = {
    isTrusted: false,
    workspaceFolders: [{ uri: { scheme: "file", fsPath: "/a path" } }],
  };
  let ran = false,
    output;
  const vscode = { workspace, window: { showWarningMessage: () => {} } };
  const channel = { show: () => {}, replace: (x) => (output = x) };
  const run = (bin, args, opts, done) => {
    ran = true;
    assert.equal(bin, "mergeproof");
    assert.deepEqual(args, ["audit", "HEAD", "--deep"]);
    assert.equal(opts.shell, false);
    assert.equal(opts.cwd, "/a path");
    done({ code: 1 }, "BLOCK", "");
  };
  review(vscode, channel, run, () => launcher("linux"));
  assert.equal(ran, false);
  workspace.isTrusted = true;
  review(vscode, channel, run, () => launcher("linux"));
  assert.equal(output, "BLOCK");
});
test(
  "pre-push reviews updates and skips deletion and creation",
  { skip: process.platform === "win32" },
  (ctx) => {
    const t = repo(),
      dir = repo();
    ctx.after(t.close);
    ctx.after(dir.close);
    t.branches({ file: "original" }, { file: "target" }, { file: "source" });
    const a = t.git("rev-parse", "main"),
      b = t.git("rev-parse", "feature"),
      zero = "0".repeat(40);
    const run = (l, r) =>
      spawnSync("sh", [resolve("integrations/ci/pre-push")], {
        cwd: t.cwd,
        input: "refs/heads/local " + l + " refs/heads/remote " + r + "\n",
        encoding: "utf8",
        env: { ...process.env, PATH: dir.cwd + ":" + process.env.PATH },
      });
    symlinkSync(
      resolve("skills/mergeproof/scripts/cli.mjs"),
      join(dir.cwd, "mergeproof"),
    );
    assert.equal(run(b, a).status, 2);
    assert.equal(run(b, zero).status, 0);
    assert.equal(run(zero, a).status, 0);
    for (const name of ["gitlab", "bitbucket"])
      assert.deepEqual(
        parseDocument(readFileSync("integrations/ci/" + name + ".yml", "utf8"))
          .errors,
        [],
      );
  },
);

test("Windows editor resolves Node and npm CLI paths without a batch shell", () => {
  const node = String.raw`C:\Program Files\nodejs\node.exe`;
  const cli = String.raw`D:\Tools & Apps\node_modules\@moeeryani\mergeproof\skills\mergeproof\scripts\cli.mjs`;
  const paths = String.raw`.;relative;"C:\Program Files\nodejs";D:\Tools & Apps`;
  const exists = file => [node, cli].includes(file);
  assert.deepEqual(launcher("win32", paths, exists), [node, cli]);
  assert.deepEqual(launcher("win32", ".", () => true), ["mergeproof"]);
});

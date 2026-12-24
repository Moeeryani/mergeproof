import { shellPath, shellOptions } from "./shell-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { repo } from "../benchmark/fixtures.mjs";
import { parseDocument } from "../skills/mergeproof/scripts/vendor/yaml.mjs";
import { review } from "../integrations/vscode/extension.cjs";
import { evaluate } from "../skills/mergeproof/scripts/evidence.mjs";
import { sarif } from "../skills/mergeproof/scripts/outputs.mjs";
import { html } from "../skills/mergeproof/scripts/report.mjs";
import { brief } from "../skills/mergeproof/scripts/review.mjs";

const cli = resolve("skills/mergeproof/scripts/cli.mjs");
const run = (cwd, args, options = {}) =>
  spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
    ...options,
  });
function fixture(t) {
  const f = repo(),
    dir = repo();
  t.after(f.close);
  t.after(dir.close);
  f.branches(
    {
      "cart.ts": "export const charge=100",
      "bank.ts": "export const limit=108",
      "checkout.ts":
        'import {charge} from "./cart";import {limit} from "./bank";\nif(charge>limit)throw Error()',
    },
    { "cart.ts": "export const charge=106" },
    { "bank.ts": "export const limit=102" },
  );
  f.git("switch", "feature");
  return { ...f, dir: dir.cwd };
}
test("setup uses local defaults and leaves settings, refs and status untouched", (t) => {
  const f = fixture(t);
  const before = f.git("show-ref");
  const plain = run(f.cwd, ["--json"]);
  assert.equal(JSON.parse(plain.stdout).mode, "deep");
  const result = run(f.cwd, ["setup", "--json"], { input: "\n\nimpact\n" });
  assert.equal(result.status, 0, result.stderr);
  const r = JSON.parse(result.stdout);
  assert.equal(r.tree, JSON.parse(plain.stdout).tree);
  assert.ok(r.impact);
  assert.equal(r.overview.warnings, 1);
  assert.equal(r.overview.schemaVersion, 1);
  assert.equal(r.overview.source, f.git("rev-parse", "HEAD"));
  assert.equal(r.overview.target, f.git("rev-parse", "main"));
  assert.equal(f.git("show-ref"), before);
  assert.equal(f.git("status", "--porcelain"), "");
  const compact = run(f.cwd, ["--brief"]);
  assert.match(
    compact.stdout,
    /WARNING · checkout.ts:2 · source-constraint · E2 · merge-induced/,
  );
  for (const input of ["", "HEAD\nmain\noops\n", "--help\nmain\nstandard\n"])
    assert.equal(run(f.cwd, ["setup"], { input }).status, 3);
});
test("grouped reports retain suppressed evidence, encode paths and keep terminal lines separate", (t) => {
  const f = fixture(t);
  const r = JSON.parse(run(f.cwd, ["--evidence", "--json"]).stdout);
  const path = "x #.ts";
  const finding = {
    ...r.findings[0],
    file: path,
    message: "</script><img>\n\u001b[31mfalse",
  };
  const loud = evaluate({ ...r, findings: [finding, finding] });
  const quiet = evaluate(loud, {
    suppress: [loud.decision.signals[0].fingerprint],
  });
  assert.doesNotMatch(brief(loud), /\nfalse|\u001b/);
  assert.doesNotMatch(brief(quiet), /<img>/);
  assert.match(html(quiet), /id="severity"/);
  assert.match(html(quiet), /<td>Suppressed<\/td>/);
  assert.doesNotMatch(html(quiet), /<img>/);
  const report = sarif(quiet).runs[0];
  assert.equal(report.properties.suppressed, 1);
  assert.equal(report.results.length, 1);
  const [item] = report.results;
  assert.equal(report.tool.driver.rules[item.ruleIndex].id, item.ruleId);
  assert.equal(
    item.locations[0].physicalLocation.artifactLocation.uri,
    "x%20%23.ts",
  );
  assert.equal(item.locations[0].physicalLocation.region.startLine, 2);
});
function github(t) {
  const f = fixture(t),
    file = join(f.dir, "writes");
  const stub = join(f.dir, "gh");
  writeFileSync(
    stub,
    `#!/usr/bin/env node
const fs=require("node:fs");
const args=process.argv.slice(2);
if(args.slice(0,3).join(" ")!=="api --hostname github.com")process.exit(9);
if(args[3]==="repos/org/project/pulls/12"){
 const path=__dirname+"/queries";
 const n=fs.existsSync(path)?Number(fs.readFileSync(path)):0;
 fs.writeFileSync(path,String(n+1));
 const state=process.env.MOCK;
 const repo={id:42,full_name:"org/project"};
 const head={sha:"${f.git("rev-parse", "feature")}",repo:{...repo}};
 const base={sha:"${f.git("rev-parse", "main")}",repo};
 if(state==="fork")head.repo.id=43;
 if(state==="deleted")head.repo=null;
 if(state==="renamed")base.repo.full_name="other/project";
 if(state==="moved" && n>=2)head.sha=base.sha;
 if(state==="late" && n>=3)base.sha=head.sha;
 console.log(JSON.stringify({head,base,state:state==="closed"?"closed":"open",number:12}));
} else if(args.slice(4).join(" ")==="--method POST --input - --silent"){
 fs.appendFileSync(__dirname+"/writes",JSON.stringify([args[3],JSON.parse(fs.readFileSync(0,"utf8"))])+"\\n");
} else process.exit(7);`,
    { mode: 0o700 },
  );
  // Windows cannot exec a shebang directly. Redirect only gh in this child.
  const preload = join(f.dir, "fake-gh.cjs");
  if (process.platform === "win32") writeFileSync(preload, `
    const cp = require("node:child_process");
    const exec = cp.execFileSync;
    cp.execFileSync = (file, args, options) => file === "gh"
      ? exec(process.execPath, [require("node:path").join(__dirname, "gh"), ...args], options)
      : exec(file, args, options);
    require("node:module").syncBuiltinESMExports();
  `);
  return {
    ...f,
    send: (args, state = "open") =>
      process.platform === "win32"
        ? spawnSync(process.execPath, ["--require", preload, cli, ...args], {
            cwd: f.cwd, encoding: "utf8", env: { ...process.env, MOCK: state },
          })
        : run(f.cwd, args, {
        env: {
          ...process.env,
          PATH: f.dir + ":" + process.env.PATH,
          MOCK: state,
        },
      }),
    writes: () =>
      existsSync(file)
        ? readFileSync(file, "utf8").trim().split("\n").map(JSON.parse)
        : [],
  };
}
const pr = ["pr", "12", "--repo", "org/project"];
test(
  "GitHub preview matches both explicit writes and includes only anchored inline signals",
  (t) => {
    const f = github(t),
      out = join(f.dir, "preview.json");
    const result = f.send(["audit", "HEAD", "main", "--github-preview", out]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(f.dir, "queries")), false);
    const payload = JSON.parse(readFileSync(out));
    assert.equal(payload.check.conclusion, "neutral");
    assert.equal(payload.check.output.annotations[0].path, "checkout.ts");
    assert.equal(payload.check.output.annotations[0].start_line, 2);
    assert.doesNotMatch(JSON.stringify(payload), /charge|limit/);
    assert.equal(
      f.send(["audit", "HEAD", "main", "--github-preview", out]).status,
      3,
    );
    const posted = f.send([...pr, "--post-check", "--post-comment"]);
    assert.equal(posted.status, 0, posted.stderr);
    assert.deepEqual(f.writes(), [
      ["repos/org/project/check-runs", payload.check],
      ["repos/org/project/issues/12/comments", payload.comment],
    ]);
    const reversed = join(f.dir, "reverse");
    f.git("switch", "main");
    f.commit("move line", {
      "checkout.ts": "\n" + readFileSync(join(f.cwd, "checkout.ts"), "utf8"),
    });
    assert.equal(
      f.send(["audit", "feature", "main", "--github-preview", reversed]).status,
      0,
    );
    assert.deepEqual(
      JSON.parse(readFileSync(reversed)).check.output.annotations,
      [],
    );
  },
);
test(
  "no implicit writes, no forks, no mixed execution, no stale PR messages",
  (t) => {
    const f = github(t);
    for (const args of [
      ["demo", "--post-comment"],
      ["pr", "12", "--post-check"],
      pr,
      [...pr, "--post-comment", "--check", "file"],
      ["pr", "12", "--repo", "../org", "--post-check"],
    ])
      assert.equal(f.send(args).status, 3, args.join(" "));
    for (const state of ["moved", "fork", "deleted", "renamed", "closed"]) {
      const result = f.send([...pr, "--post-comment"], state);
      assert.equal(result.status, 3, state);
      assert.match(result.stderr, /changed|same-repository/);
    }
    assert.deepEqual(f.writes(), []);
  },
);
test(
  "GitHub checks and comments each revalidate the base immediately before writing",
  (t) => {
    const f = github(t);
    const result = f.send([...pr, "--post-comment", "--post-check"], "late");
    assert.equal(result.status, 3);
    assert.match(result.stderr, /Created GitHub Check.*\n.*changed/);
    assert.deepEqual(
      f.writes().map((x) => x[0]),
      ["repos/org/project/check-runs"],
    );
  },
);
test("MCP evidence is opt-in, structured and restricted to the launch repository", (t) => {
  const f = fixture(t);
  const input =
    [true, "false"]
      .map((evidence, id) =>
        JSON.stringify({
          id,
          jsonrpc: "2.0",
          method: "tools/call",
          params: {
            name: "audit",
            arguments: { source: "HEAD", target: "main", evidence },
          },
        }),
      )
      .join("\n") + "\n";
  const r = spawnSync(
    process.execPath,
    [resolve("skills/mergeproof/scripts/mcp.mjs"), "--repo", f.cwd],
    { cwd: f.dir, input, encoding: "utf8" },
  );
  const [ok, bad] = r.stdout.trim().split("\n").map(JSON.parse);
  assert.equal(ok.result.structuredContent.source, f.git("rev-parse", "HEAD"));
  assert.equal(ok.result.structuredContent.warnings, 1);
  assert.equal(bad.error.code, -32602);
});
test(
  "editor diagnostics skip target edits, symlinks and unsafe locations",
  async (t) => {
    const f = fixture(t);
    const report = JSON.parse(run(f.cwd, ["--evidence", "--json"]).stdout);
    try {
      symlinkSync(join(f.dir, "outside"), join(f.cwd, "linked"));
    } catch (error) {
      if (process.platform === "win32" && error.code === "EPERM")
        return t.skip("File symlink permission unavailable");
      throw error;
    }
    writeFileSync(join(f.dir, "outside"), "");
    for (const file of [
      "linked",
      "../outside",
      "cart.ts",
      join(f.dir, "outside"),
    ]) {
      const index = report.findings.push({ ...report.findings[0], file }) - 1;
      report.decision.signals.push({
        ...report.decision.signals[0],
        indices: [index],
      });
    }
    const workspace = {
      isTrusted: true,
      workspaceFolders: [{ uri: { scheme: "file", fsPath: f.cwd } }],
    };
    const files = new Map();
    const vscode = {
      workspace,
      Uri: { file: (x) => x },
      Diagnostic: class {},
      Range: class {},
      DiagnosticSeverity: { Error: 0, Warning: 1 },
    };
    const runEditor = () =>
      review(
        vscode,
        { show() {}, replace() {} },
        (bin, args, opts, cb) => {
          assert.equal(opts.shell, false);
          assert.deepEqual(args, [
            "audit",
            "HEAD",
            "--impact",
            "--evidence",
            "--json",
          ]);
          cb(null, JSON.stringify(report));
        },
        () => ["mergeproof"],
        files,
      );
    assert.equal((await runEditor()).status, 0);
    assert.deepEqual([...files.keys()], [join(f.cwd, "checkout.ts")]);
    report.dirty = true;
    await runEditor();
    assert.equal(files.size, 0);
  },
);
for (const provider of ["gitlab", "bitbucket"])
  test(
    provider + " template executes against a disposable local Git remote",
    shellOptions,
    (t) => {
      const f = fixture(t);
      const yaml = parseDocument(
        readFileSync("integrations/ci/" + provider + ".yml", "utf8"),
      ).toJS();
      const script =
        provider === "gitlab"
          ? yaml.mergeproof.script
          : yaml.pipelines["pull-requests"]["**"][0].step.script;
      const path = shellPath(f.dir);
      f.git("remote", "add", "origin", f.cwd);
      const execute = (target, source = "42") =>
        spawnSync("sh", ["-ec", script.join("\n")], {
          cwd: f.cwd,
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: path,
            GIT_ALLOW_PROTOCOL: "file",
            CI_COMMIT_SHA: f.git("rev-parse", "HEAD"),
            CI_MERGE_REQUEST_TARGET_BRANCH_NAME: target,
            CI_MERGE_REQUEST_SOURCE_PROJECT_ID: source,
            CI_MERGE_REQUEST_TARGET_PROJECT_ID: "42",
            BITBUCKET_COMMIT: f.git("rev-parse", "HEAD"),
            BITBUCKET_PR_DESTINATION_BRANCH: target,
          },
        });
      const result = execute("main");
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /source-constraint/);
      assert.equal(execute("main:other").status, 3);
      if (provider === "gitlab") assert.equal(execute("main", "7").status, 3);
    },
  );
test("a superseded review never restores stale editor diagnostics", async () => {
  const workspace = {
    isTrusted: true,
    workspaceFolders: [{ uri: { scheme: "file", fsPath: "." } }],
  };
  const messages = [];
  const result = await review(
    { workspace },
    {
      show() {},
      replace(message) {
        messages.push(message);
      },
    },
    (_bin, _args, _opts, done) => done(null, "stale output"),
    () => ["mergeproof"],
    new Map(),
    () => false,
  );
  assert.equal(result.status, 3);
  assert.equal(messages.length, 1);
  assert.doesNotMatch(messages[0], /stale/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { domains, scenario, repo } from "../benchmark/fixtures.mjs";
import { repair } from "../skills/mergeproof/scripts/audit.mjs";
import { classifyRepair } from "../skills/mergeproof/scripts/repair.mjs";

const cli = fileURLToPath(
  new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
);
const run = (cwd, ...args) =>
  spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
const command = ["repair", "feature", "main"];
function fixture(t, domain = 0) {
  const f = domain < 0 ? repo() : scenario(domains[domain], 0);
  t.after(f.close);
  return f;
}
const endpoint = (file, pointer = "") => ({ file, pointer });
const limit = {
  id: "checkout",
  op: "lte",
  left: endpoint("a.json"),
  right: endpoint("b.json"),
};
function check(f, options = {}) {
  return repair("feature", "main", { cwd: f.cwd, ...options });
}
const state = (f) => [
  f.git("show-ref"),
  f.git("count-objects", "-v"),
  readFileSync(join(f.cwd, ".git", "index")),
  f.git("diff"),
];

for (const [index, op] of [
  [0, "lte"],
  [2, "subset"],
  [4, "contains"],
]) {
  test(
    op +
      " preview matches git apply and the generated Node assertion goes red then green",
    async (t) => {
      const f = fixture(t, index);
      const initial = state(f);
      const r = await check(f);
      assert.deepEqual(state(f), initial);
      assert.equal(r.status, "preview");
      assert.equal(r.verdict, "REVIEW");
      assert.equal(r.runtime, undefined);
      assert.equal(r.before.verdict, "BLOCK");
      assert.equal(r.after.verdict, "PASS");
      assert.deepEqual(r.compatible, {
        base: true,
        target: true,
        source: true,
        candidate: true,
      });
      assert.equal(r.op, op);
      f.git("merge", "--no-edit", "feature");
      assert.equal(r.before.tree, f.git("write-tree"));
      assert.equal(f.oracle("HEAD"), false);
      writeFileSync(join(f.cwd, r.test.file), r.test.code);
      const exec = () =>
        spawnSync(process.execPath, ["--test", r.test.file], {
          cwd: f.cwd,
          encoding: "utf8",
          env: { ...process.env, NODE_TEST_CONTEXT: undefined },
        });
      assert.equal(exec().status, 1);
      writeFileSync(join(f.cwd, "preview.patch"), r.patch);
      f.git("apply", "--index", "preview.patch");
      assert.equal(r.after.tree, f.git("write-tree"));
      assert.equal(f.oracle(r.after.tree), true);
      assert.equal(exec().status, 0);
    },
  );
}

test("a separate budget regression disqualifies the proposed edit and prevents patch export", async (t) => {
  const f = fixture(t, -1);
  f.branches(
    {
      ".mergeproof.json": {
        rules: [
          limit,
          {
            ...limit,
            id: "budget",
            left: limit.right,
            right: endpoint("c.json"),
          },
        ],
      },
      "a.json": 10,
      "b.json": 20,
      "c.json": 20,
    },
    { "a.json": 17 },
    { "b.json": 12, "c.json": 14 },
  );
  const r = await check(f, { verify: true });
  assert.equal(r.status, "rejected");
  assert.equal(r.runtime, undefined);
  assert.deepEqual(r.failed, ["budget"]);
  assert.equal(r.added[0].rule, "budget");
  const result = run(f.cwd, ...command, "--patch", "bad.patch", "--json");
  assert.equal(result.status, 1);
  assert.equal(existsSync(join(f.cwd, "bad.patch")), false);
  assert.match(result.stderr, /withheld/);
});

test("edit a nested escaped pointer without changing other bytes, mode or local edits", async (t) => {
  const f = fixture(t, -1);
  const data = (n) =>
    '{"unused": 1234567890123456789, "list":[{"a/b~": ' +
    n +
    '}], "extra":"} ]"}\n';
  f.branches(
    {
      ".mergeproof.json": {
        rules: [{ ...limit, right: endpoint("b.json", "/list/0/a~1b~0") }],
      },
      "a.json": 10,
      "b.json": data(20),
    },
    { "a.json": 17 },
    { "b.json": data(12) },
  );
  writeFileSync(join(f.cwd, "b.json"), "local");
  const before = state(f);
  const r = await check(f);
  assert.deepEqual(state(f), before);
  assert.ok(r.patch.includes("+" + data(17)));
  assert.equal(readFileSync(join(f.cwd, "b.json"), "utf8"), "local");
});

test("decline ambiguous input, unsupported selectors, unsafe integers and changed policies", async (t) => {
  for (const [b, edited, pattern] of [
    ['{"limit":20}', { "b.json": '{"limit":5,"limit":12}' }, /Duplicate/],
    ['{"limit":20}', { "b.json": '{"limit":11.5}' }, /safe integers/],
    [
      '{"limit":20}',
      { "b.json": '{"limit":12}', ".mergeproof.json": { rules: [limit] } },
      /same regular policy/,
    ],
  ]) {
    const f = fixture(t, -1);
    f.branches(
      {
        ".mergeproof.json": {
          rules: [{ ...limit, right: endpoint("b.json", "/limit") }],
        },
        "a.json": 10,
        "b.json": b,
      },
      { "a.json": 17 },
      edited,
    );
    await assert.rejects(check(f), pattern);
  }
  const f = fixture(t, -1);
  f.branches(
    {
      ".mergeproof.json": {
        rules: [{ ...limit, right: { ...limit.right, selectors: [] } }],
      },
      "a.json": 10,
      "b.json": 20,
    },
    { "a.json": 17 },
    { "b.json": 12 },
  );
  await assert.rejects(check(f), /selectors/);
});

test("reject conflicts, pre-existing problems, missing rules and unsupported operations", async (t) => {
  const f = fixture(t, -1);
  f.branches({ a: 1 }, { a: 2 }, { a: 3 });
  await assert.rejects(check(f), /clean merge/);
  const bad = fixture(t, -1);
  bad.branches(
    { ".mergeproof.json": { rules: [limit] }, "a.json": 10, "b.json": 5 },
    { "a.json": 11 },
    { "b.json": 6 },
  );
  await assert.rejects(check(bad), /merge-induced/);
  await assert.rejects(check(fixture(t), { rule: "unknown" }), /merge-induced/);
  await assert.rejects(check(fixture(t, 6)), /merge-induced/);
});

test("repair CLI exports private, exclusive previews and framework tests without execution", (t) => {
  const f = fixture(t);
  const result = run(
    f.cwd,
    ...command,
    "--rule",
    "checkout",
    "--patch",
    "checkout.patch",
    "--runner",
    "pytest",
    "--test-out",
    "test_checkout.py",
    "--output",
    "preview.json",
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No application test executed/);
  const read = (file) => readFileSync(join(f.cwd, file), "utf8");
  const report = JSON.parse(read("preview.json"));
  assert.equal(report.edit.replacement, 106);
  assert.equal(report.patch, read("checkout.patch"));
  assert.equal(report.test.code, read("test_checkout.py"));
  assert.equal(report.runtime, undefined);
  assert.equal(run(f.cwd, ...command, "--patch", "checkout.patch").status, 3);
  assert.equal(read("checkout.patch"), report.patch);
  for (const args of [
    ["audit", "feature", "main", "--verify"],
    [...command, "--repeat", "2"],
    [...command, "--check", "x"],
    [...command, "--runner", "shell"],
  ]) {
    assert.equal(run(f.cwd, ...args).status, 3);
  }
});

test("runtime requires explicit consent, compatible adapter paths and repeated attempts", async (t) => {
  const f = fixture(t);
  for (const opts of [
    { verify: "true" },
    { repeat: 2 },
    { image: "hello" },
    { verify: true, repeat: 1 },
    { verify: true, repeat: 4 },
    { adapter: "../unsafe.cjs" },
    { adapter: "absent.cjs" },
    { adapter: "cart.py" },
  ]) {
    await assert.rejects(check(f, opts), /verify|adapter|attempts/);
  }
  const task = spawnSync(process.execPath, [cli, ...command, "--verify"], {
    cwd: f.cwd,
    encoding: "utf8",
    env: { ...process.env, DOCKER_HOST: "tcp://127.0.0.1:9999" },
  });
  assert.equal(task.status, 3);
  assert.match(task.stderr, /local Unix Docker socket/);
});

test("no verification for flakes, missing attempts, parent failures or setup errors", () => {
  const good = {
    base: "pass",
    target: "pass",
    source: "pass",
    candidate: "fail",
    repaired: "pass",
  };
  function classify(changes, override = {}) {
    const states = { ...good, ...changes };
    const attempts = Object.fromEntries(
      Object.entries(states).map(([k, v]) => [k, [v, v]]),
    );
    return classifyRepair(
      { states, attempts: { ...attempts, ...override } },
      2,
    );
  }
  assert.equal(classify({}), "verified");
  assert.equal(classify({ candidate: "pass" }), "rejected");
  assert.equal(classify({ source: "fail" }), "rejected");
  assert.equal(classify({ repaired: "fail" }), "rejected");
  assert.equal(classify({ repaired: "unstable" }), "unstable");
  assert.equal(classify({}, { target: ["pass", "fail"] }), "unstable");
  assert.equal(classify({}, { candidate: ["fail"] }), "incomplete");
  assert.equal(classify({ candidate: "runner error" }), "incomplete");
});

async function model(t, respond) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    calls.push({ headers: req.headers, body: JSON.parse(body) });
    respond(res);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return {
    calls,
    ai: {
      url: "http://127.0.0.1:" + server.address().port + "/v1/chat/completions",
      model: "local",
      share: true,
    },
  };
}
function reply(res, value) {
  res.end(
    JSON.stringify({
      choices: [{ message: { content: JSON.stringify(value) } }],
    }),
  );
}

test("explicit local model can propose a bounded capacity without receiving repository text", async (t) => {
  const f = fixture(t);
  const { ai, calls } = await model(t, (res) =>
    reply(res, { explanation: "Allow limited headroom.", capacity: 107 }),
  );
  const plain = await check(f);
  assert.equal(plain.edit.replacement, 106);
  await assert.rejects(
    check(f, { ai: { ...ai, share: false } }),
    /share-repair/,
  );
  assert.equal(calls.length, 0);
  const result = await check(f, { ai });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].body.messages[1].content), {
    operation: "lte",
    current: 102,
    minimum: 106,
    maximum: 108,
  });
  assert.doesNotMatch(
    JSON.stringify(calls[0].body),
    /checkout|provider.json|consumer.json|feature|main\b/,
  );
  assert.equal(result.edit.replacement, 107);
  assert.equal(result.after.verdict, "PASS");
  assert.equal(result.advice.local, true);
  assert.equal(result.runtime, undefined);
});

test("model cannot send patch code, choose an unbounded value or follow redirects", async (t) => {
  const f = fixture(t);
  for (const value of [
    { capacity: 999 },
    { capacity: 105 },
    { capacity: 107, patch: "untrusted" },
  ]) {
    const { ai } = await model(t, (res) =>
      reply(res, { explanation: "Try it", ...value }),
    );
    await assert.rejects(check(f, { ai }), /bounded/);
  }
  const { ai, calls } = await model(t, (res) => {
    res.writeHead(302, { Location: "/elsewhere" });
    res.end();
  });
  await assert.rejects(check(f, { ai }), /302/);
  assert.equal(calls.length, 1);
  for (const url of [
    "https://example.invalid",
    "http://user@127.0.0.1",
    "http://127.0.0.1/?key=123",
    "file:///tmp/config",
  ]) {
    await assert.rejects(check(f, { ai: { ...ai, url } }), /loopback/);
  }
  await assert.rejects(
    check(f, {
      ai: { ...ai, url: "http://example.invalid", allowRemote: true },
    }),
    /HTTPS/,
  );
});

test("list explanations disclose only counts and model requests recheck branch identity", async (t) => {
  const f = fixture(t, 2);
  const { ai, calls } = await model(t, (res) =>
    reply(res, { explanation: "One more entry permits both requests." }),
  );
  const r = await check(f, { ai });
  assert.deepEqual(r.advice.shared, {
    operation: "subset",
    currentCount: 2,
    proposedCount: 3,
  });
  assert.doesNotMatch(JSON.stringify(calls), /api-a0|accepted|provider.json/);
  const moved = await model(t, (res) => {
    f.commit("move", { "moved.txt": "yes" });
    reply(res, { explanation: "try" });
  });
  await assert.rejects(check(f, { ai: moved.ai }), /Revision moved/);
});

test("an adapter disagreement or setup failure cannot stand in for a failing assertion", async (t) => {
  const f = fixture(t, -1);
  f.branches(
    {
      ".mergeproof.json": { rules: [limit] },
      "a.json": 10,
      "b.json": 20,
      "app.cjs": "exports.accepts = () => true;",
    },
    { "a.json": 17 },
    { "b.json": 12 },
  );
  const r = await check(f, { adapter: "app.cjs" });
  f.git("merge", "--no-edit", "feature");
  writeFileSync(join(f.cwd, r.test.file), r.test.code);
  for (const source of [
    "exports.accepts=()=>true;",
    "throw Error('setup failed');",
  ]) {
    writeFileSync(join(f.cwd, "app.cjs"), source);
    const task = spawnSync(process.execPath, ["--test", r.test.file], {
      cwd: f.cwd,
      env: {
        ...process.env,
        NODE_TEST_CONTEXT: undefined,
        MERGEPROOF_RECORD: "1",
      },
    });
    assert.equal(task.status, 1);
    assert.equal(existsSync(join(f.cwd, ".mergeproof-result")), false);
  }
});

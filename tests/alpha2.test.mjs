import { pythonCommand } from "../skills/mergeproof/scripts/python.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { mismatch } from "../skills/mergeproof/scripts/binding.mjs";
function fixture(ctx, base, target, source) {
  const t = repo();
  ctx.after(t.close);
  t.branches(base, target, source);
  return audit("feature", "main", { cwd: t.cwd, deep: true });
}
test("a keyword-only rename breaks a new call on the opposite branch", (ctx) => {
  const r = fixture(
    ctx,
    { "billing.py": "def charge(*, cents): return cents", "cart.py": "" },
    { "billing.py": "def charge(*, amount): return amount" },
    { "cart.py": "from billing import charge\ncharge(cents=42)" },
  );
  const issue = r.findings.find((x) => x.rule === "call-keyword");
  assert.equal(issue.origin, "new-consumer");
  assert.deepEqual(issue.states, {
    base: "not-required",
    target: "not-required",
    source: "pass",
    candidate: "fail",
  });
  assert.match(issue.message, /unexpected keyword cents/);
});
test("distinguish two calls with the same argument count and skip unknown unpacking", (ctx) => {
  const r = fixture(
    ctx,
    { "api.py": "def bill(price=1, cents=0): pass", "shop.py": "" },
    { "api.py": "def bill(price=1, amount=0): pass" },
    {
      "shop.py":
        "from api import bill\nbill(price=2)\nbill(cents=2)\nbill(**data)",
    },
  );
  assert.deepEqual(
    r.findings.filter((x) => x.rule === "call-keyword").map((x) => x.line),
    [3],
  );
});
test("do not infer the import signature for a shadowed argument or decorated callable", (ctx) => {
  const r = fixture(
    ctx,
    {
      "api.py": "def charge(cents): pass\ndef bill(cents): pass",
      "shop.py": "",
    },
    { "api.py": "def charge(amount): pass\n@adapter\ndef bill(amount): pass" },
    {
      "shop.py":
        "from api import charge,bill\ndef check(charge): charge(cents=2)\nbill(cents=1)",
    },
  );
  assert.deepEqual(r.findings, []);
});
test("all cross-branch identifier pairs are reported without leaking the shared value", (ctx) => {
  const r = fixture(
    ctx,
    { README: "base" },
    { "a.json": { sku: "private" }, "b.json": { sku: "private" } },
    { "c.json": { sku: "private" }, "d.json": { sku: "private" } },
  );
  const pairs = r.findings.filter((x) => x.rule === "identifier-collision");
  assert.equal(pairs.length, 4);
  assert.equal(
    new Set(pairs.map((f) => [f.file, f.other].sort().join())).size,
    4,
  );
  assert.doesNotMatch(JSON.stringify(pairs), /private/);
});
test("Python argument decisions agree with inspect.Signature.bind", () => {
  const checker = `
import inspect,itertools,json,sys
def f(a,b=2,/,c=3,*,d,e=4): pass
def g(a,/,**kw): pass
def h(*args,key=None,**kw): pass
def k(x,*,y): pass
for fn in [f,g,h,k]:
 for n in range(5):
  for kw in [[],['a'],['b'],['d'],['c','d'],['x','y'],['other'],['key']]:
   try:
    inspect.signature(fn).bind(*[1]*n,**dict.fromkeys(kw,1))
    valid=True
   except TypeError:valid=False
   print(json.dumps([fn.__name__,n,kw,valid]))
`;
  const data = spawnSync(pythonCommand(), ["-I", "-S", "-c", checker], {
    encoding: "utf8",
  });
  assert.equal(data.status, 0, data.stderr);
  const source = checker.split("for fn")[0];
  const extracted = spawnSync(
    pythonCommand(),
    ["-I", "-S", "skills/mergeproof/scripts/python_ast.py"],
    { input: JSON.stringify([source]), encoding: "utf8" },
  );
  const { defs } = JSON.parse(extracted.stdout)[0];
  for (const row of data.stdout.trim().split("\n")) {
    const [name, argc, keywords, valid] = JSON.parse(row);
    assert.equal(mismatch(defs[name], { argc, keywords }) === null, valid, row);
  }
});
test("a shadowed argument in one Python scope leaves the imported name usable elsewhere", (ctx) => {
  const r = fixture(
    ctx,
    { "api.py": "def charge(cents): pass", "shop.py": "" },
    { "api.py": "def charge(amount): pass" },
    {
      "shop.py":
        "from api import charge\ndef local(charge): charge(cents=1)\ndef remote(): charge(cents=2)",
    },
  );
  assert.deepEqual(
    r.findings.filter((x) => x.rule === "call-keyword").map((x) => x.line),
    [3],
  );
});
test("a nested return does not hide a changed dictionary contract", (ctx) => {
  const r = fixture(
    ctx,
    { "api.py": 'def price(): return {"cents":1}', "shop.py": "" },
    {
      "api.py":
        'def price():\n def helper(): return 1\n return {"amount":helper()}',
    },
    { "shop.py": 'from api import price\nprint(price()["cents"])' },
  );
  assert.equal(r.findings.filter((f) => f.rule === "return-field").length, 1);
});
test("one UTF-8 BOM is tolerated in JSON without accepting malformed records", (ctx) => {
  const r = fixture(
    ctx,
    { x: "test" },
    { "a.json": '\uFEFF{"sku":"42"}' },
    { "b.json": '\uFEFF{"sku":"42"}', "invalid.json": "\uFEFF{]" },
  );
  assert.ok(r.findings.some((f) => f.rule === "identifier-collision"));
  assert.deepEqual(r.gaps, [
    "Invalid data for inferred comparison in invalid.json",
  ]);
});
test("a truncated role without a counterpart cannot form a pair", (ctx) => {
  const items = Array.from({ length: 85 }, (_, i) => ({
    id: i,
    status: "active",
  }));
  for (const paired of [false, true]) {
    const r = fixture(
      ctx,
      {
        "items.json": items,
        ...(paired ? { "allowed.json": { allowedStatuses: ["active"] } } : {}),
      },
      { info: "x" },
      { "items.json": items.slice(1) },
    );
    assert.equal(
      r.gaps.some((g) => g.includes("field or pair limit")),
      paired,
    );
  }
});
test("marker scan reaches a changed file after the former 500-file cap", (ctx) => {
  const batch = Object.fromEntries(
    Array.from({ length: 510 }, (_, i) => [
      "item" + i + ".js",
      "export const item=1",
    ]),
  );
  const r = fixture(
    ctx,
    { readme: "base" },
    { readme: "target" },
    {
      ...batch,
      "z.js": "<<<<<<< branch\nlet x=1\n=======\nlet x=2\n>>>>>>> other",
    },
  );
  assert.ok(
    r.findings.some(
      (f) => f.rule === "committed-conflict" && f.file === "z.js",
    ),
  );
});
test("historical inference reaches beyond 48 changed pairs and retains an explicit upper bound", (ctx) => {
  for (const count of [55, 257]) {
    const t = repo();
    ctx.after(t.close);
    const docs = (step) =>
      Object.fromEntries(
        Array.from({ length: count }, (_, i) => [
          "row" + i,
          "id" + i + "-" + step,
        ]),
      );
    for (const step of [1, 2, 3])
      t.commit("matching history " + step, {
        "a.json": docs(step),
        "b.json": docs(step),
      });
    t.git("switch", "-qc", "feature");
    t.commit("incoming", { "a.json": docs(4) });
    t.git("switch", "main");
    t.commit("target", { readme: "target" });
    const r = audit("feature", "main", { cwd: t.cwd, deep: true });
    assert.equal(r.discovery.suggestions.length, Math.min(count, 256));
    assert.equal(
      r.gaps.some((g) => g.includes("256 seed pairs")),
      count > 256,
    );
  }
});
test("discovery identifies an unreadable baseline by path without exposing the contents", (ctx) => {
  const r = fixture(
    ctx,
    { "invalid.json": "secret", "item.json": { price: 1 } },
    { a: "a" },
    { "item.json": { price: 2 } },
  );
  assert.deepEqual(r.discovery.unreadable, ["invalid.json"]);
  assert.doesNotMatch(JSON.stringify(r.discovery), /secret/);
});
test("Python launcher follows platform naming", () => {
  assert.equal(pythonCommand("win32"), "python");
  for (const os of ["linux", "darwin"])
    assert.equal(pythonCommand(os), "python3");
});

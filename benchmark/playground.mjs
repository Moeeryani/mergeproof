// Create real Git merges and compare their trees and behavior to MergeProof.
// The browser receives only observations from these fixed, authored examples.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "./fixtures.mjs";
import { checkout } from "./parallel.mjs";
import { audit, matrix } from "../skills/mergeproof/scripts/audit.mjs";
import { pythonCommand } from "../skills/mergeproof/scripts/python.mjs";

const range = (max) => ({ min: 10, max });
const contracts = {
  checkout: {
    op: "lte",
    left: "cart",
    right: "gateway",
    a: "charge",
    b: "limit",
    base: [100, 108],
    target: 106,
    choices: [102, 106, 107],
    test: (amount, cap) => cap - amount >= 0,
  },
  customer: {
    op: "subset",
    left: "profile",
    right: "service",
    a: "required",
    b: "returned",
    base: [["id"], ["id", "email", "phone"]],
    target: ["id", "email"],
    choices: [
      ["id", "phone"],
      ["id", "email"],
      ["id", "email", "phone", "name"],
    ],
    test: (needs, provides) => needs.every((k) => new Set(provides).has(k)),
  },
  withdrawal: {
    op: "rangeSubset",
    left: "atm",
    right: "bank",
    a: "offered",
    b: "accepted",
    base: [range(500), range(1000)],
    target: range(800),
    choices: [range(600), range(800), range(900)],
    test: (offered, accepted) => {
      for (let n = offered.min; n <= offered.max; n++)
        if (n < accepted.min || n > accepted.max) return false;
      return true;
    },
  },
};
const edits = [
  "ALTER TABLE users RENAME COLUMN email TO contact;",
  "ALTER TABLE users RENAME COLUMN city TO location;",
  "ALTER TABLE users ADD COLUMN contact TEXT;",
];
const caps = [20, 24, 28];
export const demos = [...Object.keys(contracts), "migration", "parallel"];
const json = (f, ref, file) => JSON.parse(f.git("show", ref + ":" + file));

function declared(f, id, option) {
  const { op, left, right, a, b, base, target, choices, test } = contracts[id];
  const l = left + ".json",
    r = right + ".json";
  const policy = {
    rules: [
      {
        id,
        op,
        left: { file: l, pointer: "/" + a },
        right: { file: r, pointer: "/" + b },
      },
    ],
  };
  f.branches(
    {
      ".mergeproof.json": policy,
      [l]: { [a]: base[0] },
      [r]: { [b]: base[1] },
    },
    { [l]: { [a]: target } },
    { [r]: { [b]: choices[option] } },
  );
  return {
    rule: id,
    files: [l, r],
    inspect: (ref) => {
      const values = [json(f, ref, l)[a], json(f, ref, r)[b]];
      return { values, ok: test(...values) };
    },
  };
}

function migration(f, option) {
  const app = "backend/users.py",
    sql = "db/002_contact.sql",
    schema = "db/001_users.sql";
  const query = (column) =>
    'def profile(db):\n    return db.execute("SELECT id, ' +
    column +
    ' FROM users")\n';
  f.branches(
    {
      [schema]:
        "CREATE TABLE users (id INTEGER, name TEXT, email TEXT, city TEXT);\n",
      [app]: query("name"),
    },
    { [app]: query("email") },
    { [sql]: edits[option] + "\n" },
  );
  return {
    rule: "contract-mismatch",
    files: [app, sql],
    inspect: (ref) => {
      const select = f
        .git("show", ref + ":" + app)
        .match(/execute\("([^"]+)"\)/)[1];
      const alter = f.git("ls-tree", "--name-only", ref, "--", sql)
        ? f.git("show", ref + ":" + sql)
        : "";
      const ok =
        execFileSync(
          pythonCommand(),
          [
            "-I",
            "-S",
            "-c",
            `
import json, sqlite3, sys
schema, alter, query = json.load(sys.stdin)
db = sqlite3.connect(":memory:")
db.execute(schema)
if alter:
    db.execute(alter)
try:
    db.execute(query)
except sqlite3.OperationalError as error:
    if str(error) != "no such column: email":
        raise
    print("missing")
else:
    print("ok")
`,
          ],
          {
            input: JSON.stringify([
              f.git("show", ref + ":" + schema),
              alter,
              select,
            ]),
            encoding: "utf8",
          },
        ).trim() === "ok";
      return { values: [select, alter || "—"], ok };
    },
  };
}

function twoBranches(f, id, option) {
  const sql = id === "migration";
  const { inspect, rule, files } = sql
    ? migration(f, option)
    : declared(f, id, option);
  const r = audit("feature", "main", {
    cwd: f.cwd,
    evidence: true,
    impact: sql,
  });
  f.git("merge", "--no-edit", "feature");
  assert.equal(f.git("rev-parse", "HEAD^{tree}"), r.tree);
  const snapshots = [r.base, r.target, r.source, "HEAD"].map(inspect);
  assert.deepEqual(
    snapshots.map((x) => x.ok),
    [true, true, true, option !== 0],
  );
  const hit = r.decision.signals.find((s) => s.rule === rule);
  assert.equal(Boolean(hit), option === 0, JSON.stringify(r.findings));
  if (!sql) assert.equal(r.verdict, option === 0 ? "BLOCK" : "PASS");
  else if (!option) assert.equal(r.verdict, "REVIEW");
  return {
    files,
    rule,
    tree: r.tree,
    verdict: r.verdict,
    snapshots,
    coverage: r.decision.coverage.complete,
    signals: r.decision.signals.map(({ rule, evidence, attribution }) => ({
      rule,
      evidence,
      attribution,
    })),
  };
}

function agents(f, option) {
  const refs = checkout(f, caps[option]);
  const r = matrix(refs, { cwd: f.cwd, maxSize: 3 });
  assert.equal(r.testedOrders, 12);
  assert.equal(r.untestedOrders, 0);
  function inspect(ref) {
    const { unitPriceMinor, quantity } = json(f, ref, "order.json");
    const { limitMinor } = json(f, ref, "provider.json");
    return {
      values: [unitPriceMinor, quantity, limitMinor],
      ok: unitPriceMinor * quantity <= limitMinor,
    };
  }
  const snapshots = ["main", ...refs].map(inspect);
  assert(snapshots.every((s) => s.ok));
  const orders = [];
  for (const group of r.combinations)
    for (const order of group.orders) {
      f.git("switch", "-qc", "trial-" + orders.length, "main");
      for (const ref of order.refs) f.git("merge", "--no-edit", ref);
      assert.equal(f.git("rev-parse", "HEAD^{tree}"), order.tree);
      const result = inspect("HEAD");
      assert.equal(result.ok, order.refs.length === 2 || option !== 0);
      assert.equal(order.verdict, result.ok ? "PASS" : "BLOCK");
      orders.push({
        refs: order.refs,
        tree: order.tree,
        verdict: order.verdict,
        ...result,
      });
    }
  const triples = orders.filter((o) => o.refs.length === 3);
  assert.equal(new Set(triples.map((o) => o.tree)).size, 1);
  const { tree, verdict, values, ok } = triples[0];
  snapshots.push({ values, ok });
  return {
    files: ["order.json", "provider.json"],
    rule: "order-cap",
    tree,
    verdict,
    snapshots,
    orders,
  };
}

export function runDemo(id, option) {
  assert(demos.includes(id) && [0, 1, 2].includes(option));
  const f = repo();
  try {
    return id === "parallel" ? agents(f, option) : twoBranches(f, id, option);
  } finally {
    f.close();
  }
}
const file = (name) =>
  new URL("../examples/playground/" + name, import.meta.url);
const read = (name) => readFileSync(file(name), "utf8");
export function render(data) {
  const js = read("app.js");
  const hash = createHash("sha256").update(js).digest("base64");
  return read("template.html")
    .replace("@@VERSION@@", JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version)
    .replace("@@HASH@@", hash)
    .replace("@@DATA@@", () => JSON.stringify(data).replaceAll("<", "\\u003c"))
    .replace("@@APP@@", () => js);
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const [flag] = process.argv.slice(2);
  if (flag && !["--check", "--build", ...demos].includes(flag))
    throw Error("Choose " + demos.join(", "));
  const data = {};
  for (const id of demos) {
    if (demos.includes(flag) && flag !== id) continue;
    data[id] = [0, 1, 2].map((option) => {
      const r = runDemo(id, option);
      console.log(
        id,
        option,
        r.verdict,
        r.tree,
        JSON.stringify(r.snapshots.at(-1).values),
        r.orders?.length ?? r.signals.map((s) => s.rule).join(","),
      );
      return r;
    });
  }
  if (flag === "--build") writeFileSync(file("index.html"), render(data));
  if (flag === "--check")
    assert(
      read("index.html") === render(data),
      "Playground drift. Inspect the runs before rebuilding.",
    );
}

// No application runtime required. Only SQL from these fixed fixtures is
// executed against a private in-memory SQLite database.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { repo } from "./fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { pythonCommand } from "../skills/mergeproof/scripts/python.mjs";
import { html, summary } from "../skills/mergeproof/scripts/report.mjs";

const f = repo();
try {
  const server = (column) => `from fastapi import FastAPI
api = FastAPI()

@api.get("/users/{id}")
def customer(id):
    return db.execute("SELECT id, ${column} FROM users")
`;
  const path = "backend/users.py",
    migration = "db/002_contact.sql";
  f.branches(
    {
      "frontend/profile.ts": 'export const load = () => fetch("/users/7")',
      [path]: server("name"),
      "db/001_create.sql":
        "CREATE TABLE users (id INTEGER, name TEXT, email TEXT);",
    },
    { [path]: server("email") },
    { [migration]: "ALTER TABLE users RENAME COLUMN email TO contact;" },
  );
  const r = audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  f.git("merge", "--no-edit", "feature");
  assert.equal(f.git("rev-parse", "HEAD^{tree}"), r.tree);
  const oracle = (rev) => {
    const available = f.git("ls-tree", "-r", "--name-only", rev).split("\n");
    const read = (file) => f.git("show", rev + ":" + file);
    const statements = available.filter((x) => x.endsWith(".sql")).map(read);
    const query = read(path).match(/execute\("([^"]+)"\)/)[1];
    return execFileSync(
      pythonCommand(),
      [
        "-I",
        "-S",
        "-c",
        `
import json,sqlite3,sys
statements,query = json.load(sys.stdin)
db = sqlite3.connect(":memory:")
for sql in statements:
    db.execute(sql)
try:
    db.execute(query)
except sqlite3.OperationalError as e:
    if str(e) != "no such column: email":
        raise
    print("fail")
else:
    print("pass")
`,
      ],
      { encoding: "utf8", input: JSON.stringify([statements, query]) },
    ).trim();
  };
  const expected = Object.fromEntries(
    Object.entries({
      base: r.base,
      target: r.target,
      source: r.source,
      candidate: "HEAD",
    }).map(([k, ref]) => [k, oracle(ref)]),
  );
  assert.deepEqual(expected, {
    base: "pass",
    target: "pass",
    source: "pass",
    candidate: "fail",
  });
  const issue = r.findings.find(
    (x) => x.rule === "contract-mismatch" && x.file === path,
  );
  assert.deepEqual(issue.states, expected);
  assert.equal(issue.origin, "combined-only");
  assert(r.impact.affected.includes("frontend/profile.ts"));
  f.commit("match new column", { [path]: server("contact") });
  assert.equal(oracle("HEAD"), "pass");
  const fixed = audit("HEAD", r.target, {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  assert(!fixed.findings.some((x) => x.rule === "contract-mismatch"));
  console.log(summary(r));
  console.log("SQLite confirmed the failing merge and the repaired SELECT.");
  if (process.argv[2])
    writeFileSync(process.argv[2], html(r), { flag: "wx", mode: 0o600 });
} finally {
  f.close();
}

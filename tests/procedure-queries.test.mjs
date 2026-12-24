import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "../skills/mergeproof/scripts/contract-data.mjs";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";

const schema =
  "CREATE TABLE jobs (id int, team int, state text); CREATE TABLE teams (id int, active boolean);";
const fn = (body) =>
  "CREATE FUNCTION guard() RETURNS trigger AS $guard$\nBEGIN\n" +
  body +
  "\nRETURN NEW; END $guard$ LANGUAGE plpgsql;";
function inspect(body) {
  const gaps = [],
    reads = {};
  sql(
    schema + "\n" + fn(body),
    (kind, name, data) => {
      if (kind === "sql") (reads[name] ??= []).push(...data.read);
    },
    new Map(),
    "guard.sql",
    (x) => gaps.push(x),
    undefined,
    () => {},
  );
  return { gaps, reads };
}
test("bind aliases to the correct tables inside SELECT EXISTS and ignore trigger variables", () => {
  const r = inspect(
    "SELECT EXISTS (SELECT 1 FROM jobs j JOIN teams AS t ON t.id=j.team WHERE j.id=NEW.id AND t.active AND j.state IN ('x','y')) INTO valid;",
  );
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(r.reads.jobs.sort(), ["id", "state", "team"]);
  assert.deepEqual(r.reads.teams.sort(), ["active", "id"]);
});
test("SELECT INTO, row variables, locking and PERFORM preserve read columns", () => {
  const r = inspect(
    "SELECT * INTO rec FROM jobs WHERE id=OLD.id FOR UPDATE; PERFORM id FROM teams WHERE id=rec.team ORDER BY id FOR UPDATE;",
  );
  assert.deepEqual(r.gaps, []);
  assert.ok(r.reads.jobs.includes("team"));
  assert.ok(r.reads.teams.includes("id"));
});
test("a JSON iterator over a local value has no persistent table", () => {
  const r = inspect(
    "FOR entry IN SELECT key,value FROM jsonb_each(p_counts) LOOP RAISE NOTICE 'ignore FROM hidden'; END LOOP;",
  );
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(r.reads, {});
});
test("unsupported accesses stay explicit even alongside a simple read", () => {
  for (const stmt of [
    "UPDATE jobs SET state='x' RETURNING id;",
    "SELECT x.id FROM jobs j;",
    "SELECT id FROM jobs j JOIN teams t ON j.team=t.id;",
    "SELECT * FROM arbitrary_function(input);",
    "SELECT invalid FROM jsonb_each(p_counts);",
    "SELECT id FROM jobs UNION SELECT id FROM teams;",
    "SELECT id FROM jobs,teams;",
    "SELECT id FROM jobs ORDER BY (SELECT id FROM teams);",
    "SELECT id FROM jobs WHERE EXISTS(SELECT 1 FROM teams t WHERE t.id=jobs.team);",
  ]) {
    const r = inspect("SELECT id INTO x FROM jobs; " + stmt);
    assert.ok(r.gaps.length, stmt);
  }
});
test("a removed procedure column that breaks only the merge is reported", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches(
    { "001.sql": schema },
    { "002.sql": "ALTER TABLE jobs DROP COLUMN state;" },
    {
      "003.sql": fn(
        "IF EXISTS (SELECT 1 FROM jobs j WHERE j.state = 'ready') THEN RETURN NEW; END IF;",
      ),
    },
  );
  const r = audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  assert.ok(
    r.edges.some(
      (e) => e.from === "003.sql" && e.to === "002.sql" && e.kind === "sql",
    ),
  );
  assert.ok(
    r.findings.some(
      (x) =>
        x.origin === "combined-only" && x.message.includes("missing state"),
    ),
  );
});

test("parameters and local variables are not reported as missing table columns", () => {
  const reads = [],
    gaps = [];
  sql(
    schema +
      fn("SELECT state INTO v FROM jobs WHERE id=target;").replace(
        "guard()",
        "guard(target uuid)",
      ),
    (kind, name, o) => reads.push(...o.read),
    new Map(),
    "a.sql",
    (x) => gaps.push(x),
  );
  assert.deepEqual(gaps, []);
  assert.deepEqual(reads.sort(), ["id", "state"]);
  const ambiguous = inspect(
    "DECLARE id integer; BEGIN SELECT state FROM jobs WHERE id=1; END;",
  );
  assert.ok(ambiguous.gaps.length);
});
test("qualified row selections and boolean existence guards maintain record fields", () => {
  const r = inspect(
    "DECLARE valid boolean; BEGIN SELECT j.* INTO rec FROM jobs j JOIN teams t ON j.team=t.id; SELECT valid AND EXISTS(SELECT 1 FROM teams WHERE id=rec.id) INTO valid; END;",
  );
  assert.deepEqual(r.gaps, []);
  assert.ok(r.reads.jobs.includes("id"));
});
test("a lateral JSON array is not a database table and preserves the source column", () => {
  const r = inspect(
    "IF EXISTS(SELECT 1 FROM jobs j CROSS JOIN LATERAL jsonb_array_elements(j.state->'a') item WHERE j.id=NEW.id AND item->>'b'='x') THEN RETURN OLD; END IF;",
  );
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(r.reads.jobs.sort(), ["id", "state"]);
});
test("routine-local aliases do not hide invalid or out-of-scope column accesses", () => {
  for (const body of [
    "SELECT j.id FROM jobs j CROSS JOIN LATERAL jsonb_array_elements(z.state) a;",
    "SELECT id FROM jobs j WHERE unknown.id=1;",
    "SELECT id FROM jobs j WHERE j.id IN (SELECT id FROM teams);",
    "SELECT id FROM jobs j JOIN teams t USING(id);",
    "SELECT j.id FROM jobs j JOIN teams j ON true;",
  ]) {
    assert.ok(inspect(body).gaps.length, body);
  }
});

test("repeatable record bindings must agree on their source and JSON access tracks the owning field", () => {
  const r = inspect(
    "SELECT * INTO rec FROM jobs WHERE id=1; SELECT j.* INTO rec FROM jobs j WHERE j.id=2; SELECT value INTO v FROM jsonb_array_elements(rec.state->'a') WHERE value->>'id'=NEW.id::text;",
  );
  assert.deepEqual(r.gaps, []);
  assert.ok(r.reads.jobs.includes("state"));
  assert.ok(
    inspect("SELECT * INTO rec FROM jobs; SELECT * INTO rec FROM teams;").gaps
      .length,
  );
});
test("a column called key is validated and unbound expressions never produce a clean report", () => {
  assert.ok(inspect("SELECT key FROM jobs;").reads.jobs.includes("key"));
  assert.ok(
    inspect("SELECT id FROM jobs WHERE id IN (SELECT id FROM teams);").gaps
      .length,
  );
  assert.ok(
    inspect("SELECT id FROM jobs WHERE id IN (SELECT id FROM teams;").gaps
      .length,
  );
});

test("a later record variable cannot capture an earlier alias", () => {
  const r = inspect(
    "SELECT rec.active INTO flag FROM teams rec WHERE rec.id=1; SELECT * INTO rec FROM jobs; IF rec.team IS NOT NULL THEN RETURN NEW; END IF;",
  );
  assert.deepEqual(r.gaps, []);
  assert.ok(!r.reads.jobs.includes("active"));
  assert.ok(r.reads.jobs.includes("team"));
});
test("unbalanced wrappers and SQL parameterized table functions stay incomplete", () => {
  assert.ok(inspect("IF EXISTS(SELECT 1 FROM jobs; END IF;").gaps.length);
  assert.ok(inspect("SELECT * FROM unknown_rows(NEW.x);").gaps.length);
});

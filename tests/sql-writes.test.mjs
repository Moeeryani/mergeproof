import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "../skills/mergeproof/scripts/contract-data.mjs";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
const schema =
  "CREATE TABLE jobs(id int, state text, owner int); CREATE TABLE people(id int, label text);";
function routine(body) {
  return (
    "CREATE FUNCTION guard() RETURNS trigger AS $$ BEGIN " +
    body +
    " RETURN NEW; END $$ LANGUAGE plpgsql;"
  );
}
function inspect(body, wrap = true) {
  const facts = [],
    gaps = [];
  sql(
    schema + (wrap ? routine(body) : body),
    (kind, name, x) => {
      if (kind === "sql") facts.push({ name, ...x });
    },
    new Map(),
    "a.sql",
    (x) => gaps.push(x),
    undefined,
    () => {},
  );
  return { facts, gaps };
}
function fields(body, expected, wrap) {
  const r = inspect(body, wrap);
  assert.deepEqual(r.gaps, []);
  const got = {};
  for (const x of r.facts)
    got[x.name] = [...new Set([...(got[x.name] ?? []), ...x.read])].sort();
  assert.deepEqual(got, expected);
}
test("INSERT binds explicit columns, multiple rows, conflict keys and excluded references", () => {
  fields(
    "INSERT INTO jobs(id,state) VALUES(NEW.id,'a'),(OLD.id,coalesce(NEW.state,'b')) ON CONFLICT (id) DO UPDATE SET state=excluded.state;",
    { jobs: ["id", "state"] },
  );
});
test("UPDATE FROM resolves both sides, assignments and predicates", () => {
  fields(
    "UPDATE jobs j SET state=coalesce(p.label,j.state), owner=p.id FROM people p WHERE j.id=p.id AND j.owner IS NULL;",
    { jobs: ["id", "owner", "state"], people: ["id", "label"] },
  );
});
test("DELETE USING and correlated NOT EXISTS bind aliases in their own scopes", () => {
  fields("DELETE FROM jobs j USING people p WHERE p.id=j.owner;", {
    jobs: ["owner"],
    people: ["id"],
  });
  fields(
    "DELETE FROM jobs j WHERE j.id=OLD.id AND NOT EXISTS(SELECT 1 FROM people p WHERE p.id=j.owner);",
    { jobs: ["id", "owner"], people: ["id"] },
  );
});
test("INSERT SELECT tracks source and conflict keys without requiring all target columns", () => {
  fields(
    "INSERT INTO jobs(id,state) SELECT p.id,p.label FROM people p WHERE EXISTS (SELECT 1 FROM jobs j WHERE j.owner=p.id) ON CONFLICT DO NOTHING;",
    { jobs: ["id", "owner", "state"], people: ["id", "label"] },
  );
});
test("top-level writes work without a procedure and DELETE without predicates still requires its table", () => {
  for (const [q, expected] of [
    ["UPDATE jobs SET state='done';", ["state"]],
    ["DELETE FROM jobs;", []],
    ["INSERT INTO jobs(id) VALUES(1) ON CONFLICT (id) DO NOTHING;", ["id"]],
  ])
    fields(q, { jobs: expected }, false);
});
test("unresolved or malformed writes keep a gap and emit no partial procedure facts", () => {
  for (const bad of [
    "UPDATE jobs SET state=unknown.value;",
    "UPDATE jobs SET id=1, id=2;",
    "INSERT INTO jobs VALUES (1);",
    "INSERT INTO jobs(id,state) VALUES(1);",
    "INSERT INTO jobs(id) SELECT id,label FROM people;",
    "DELETE FROM missing WHERE id=1;",
    "DELETE FROM jobs WHERE id=1 RETURNING *;",
    "UPDATE jobs SET state='v' FROM people WHERE id=1;",
    "MERGE INTO jobs USING people ON true;",
  ]) {
    const r = inspect("SELECT id INTO t FROM jobs; " + bad);
    assert.ok(r.gaps.length, bad);
    assert.deepEqual(r.facts, [], bad);
  }
});
test("quoted data is never interpreted as SQL or included in facts", () => {
  const r = inspect(
    "UPDATE jobs SET state='private; DELETE FROM people;' WHERE id=NEW.id;",
  );
  assert.deepEqual(r.gaps, []);
  assert.equal(r.facts.length, 1);
  assert.ok(!JSON.stringify(r).includes("private"));
});
for (const statement of [
  "INSERT INTO jobs(state) VALUES ('open');",
  "UPDATE jobs SET state='open' WHERE id=NEW.id;",
  "DELETE FROM jobs WHERE state='old';",
]) {
  test(
    statement.split(" ")[0] +
      " reports a removed column only in the combined tree",
    (t) => {
      const f = repo();
      t.after(f.close);
      f.branches(
        { "001.sql": schema },
        { "002.sql": "ALTER TABLE jobs DROP COLUMN state;" },
        { "003.sql": routine(statement) },
      );
      const r = audit("feature", "main", {
        cwd: f.cwd,
        impact: true,
        evidence: true,
      });
      assert.ok(
        r.findings.some(
          (x) =>
            x.origin === "combined-only" && x.message.includes("missing state"),
        ),
      );
    },
  );
}

test("INSERT SELECT supports grouped aggregates and conflict keys", () => {
  fields(
    "INSERT INTO jobs(owner,id) SELECT id,count(*)::integer FROM people GROUP BY id,label ON CONFLICT(owner) DO NOTHING;",
    { jobs: ["id", "owner"], people: ["id", "label"] },
  );
});
test("UPDATE can rebuild an array through WITH ORDINALITY without inventing table columns", () => {
  fields(
    "UPDATE jobs j SET state=(SELECT jsonb_agg(m ORDER BY ordinal) FROM jsonb_array_elements(j.state->'x') WITH ORDINALITY a(m,ordinal) JOIN people p ON p.id=(m->>'id')::int);",
    { jobs: ["state"], people: ["id"] },
  );
});
test("a correlated JSON iterator resolves a named outer field and a real inner table", () => {
  fields(
    "IF EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.items) entry WHERE NOT EXISTS (SELECT 1 FROM people p WHERE p.id::text=entry->>'id')) THEN RETURN OLD; END IF;",
    { people: ["id"] },
  );
});
test("unsupported JSON iterator names and variable collisions stay visible", () => {
  for (const q of [
    "UPDATE jobs j SET state=(SELECT jsonb_agg(m) FROM jsonb_array_elements(z.state) WITH ORDINALITY a(m,n));",
    "UPDATE jobs j SET state=(SELECT jsonb_agg(m) FROM jsonb_array_elements(j.state) WITH ORDINALITY a(m,m));",
    "UPDATE jobs j SET state=(SELECT label FROM people WHERE id=1 UNION SELECT state FROM jobs);",
  ])
    assert.ok(inspect(q).gaps.length, q);
});

test("driver parameters and named arguments do not become database columns", () => {
  fields(
    "UPDATE jobs SET state=%s WHERE id=%(job_id)s AND owner=$1 AND now()>now()-make_interval(secs => %s);",
    { jobs: ["id", "owner", "state"] },
    false,
  );
});
test("plain RETURNING and DEFAULT VALUES on statements track returned fields", () => {
  fields(
    "INSERT INTO jobs DEFAULT VALUES RETURNING id;",
    { jobs: ["id"] },
    false,
  );
  fields(
    "INSERT INTO jobs(id,state) SELECT id,%s FROM people ON CONFLICT(id) DO UPDATE SET state=excluded.state RETURNING owner;",
    { jobs: ["id", "owner", "state"], people: ["id"] },
    false,
  );
  assert.ok(
    inspect("UPDATE jobs SET state='done' RETURNING unknown.field;", false).gaps
      .length,
  );
});
test("array constructors never appear as column dependencies", () => {
  fields(
    "UPDATE jobs SET state=coalesce(state, ARRAY['a','b']::text) WHERE id=$1;",
    { jobs: ["id", "state"] },
    false,
  );
});
test("correlated unnest of a declared array and set_config remain distinct from real tables", () => {
  fields(
    "DECLARE ids uuid[]; BEGIN DELETE FROM jobs j WHERE j.id=ANY(ids) OR EXISTS(SELECT 1 FROM unnest(ids) i WHERE j.state LIKE '%'||i::text||'%'); PERFORM set_config('x','y',true); END;",
    { jobs: ["id", "state"] },
  );
});

test("positional VALUES requires a complete known row shape", () => {
  fields(
    "INSERT INTO jobs VALUES(1,'open',2);",
    { jobs: ["id", "owner", "state"] },
    false,
  );
  assert.ok(inspect("INSERT INTO jobs VALUES(1,2);", false).gaps.length);
});
test("aggregate and scalar subqueries preserve INSERT and UPDATE source references", () => {
  fields(
    "UPDATE jobs SET state=(SELECT label FROM people WHERE id=$1) WHERE id=$2;",
    { jobs: ["id", "state"], people: ["id", "label"] },
    false,
  );
  fields(
    "INSERT INTO jobs(id,state) SELECT max(id),coalesce((SELECT label FROM people LIMIT 1),'a') FROM people HAVING NOT EXISTS(SELECT 1 FROM jobs WHERE state='x');",
    { jobs: ["id", "state"], people: ["id", "label"] },
    false,
  );
});
test("a file-local CREATE TABLE is scoped to the same receiver and never replaces the repository schema", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches(
    { "001.sql": schema },
    {
      "local.ts":
        "db.exec('CREATE TABLE jobs(x int);'); db.query('INSERT INTO jobs VALUES(1)'); prod.query('UPDATE jobs SET state=$1 WHERE id=$2');",
    },
    {
      "app.py":
        "def run(conn):\n    conn.execute('CREATE TABLE jobs(z int)')\n    conn.execute('INSERT INTO jobs VALUES(%s)')\n",
    },
  );
  const r = audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  assert.deepEqual(r.gaps, []);
  assert.ok(
    r.edges.some(
      (x) => x.kind === "sql" && x.from === "local.ts" && x.to === "001.sql",
    ),
  );
  assert.ok(
    !r.edges.some(
      (x) => x.kind === "sql" && x.from === "app.py" && x.to === "001.sql",
    ),
  );
  assert.equal(
    r.impact.checks.filter(
      (x) => x.kind === "sql" && x.states.candidate === "pass",
    ).length,
    3,
  );
});

test("migration writes use their statement-time schema while replaced functions stop consuming old columns", (t) => {
  const f = repo();
  t.after(f.close);
  const before =
    schema + routine("SELECT state INTO v FROM jobs WHERE id=NEW.id;");
  const migrate =
    "UPDATE jobs SET state='done'; ALTER TABLE jobs DROP COLUMN state;" +
    routine("SELECT owner INTO v FROM jobs WHERE id=NEW.id;").replace(
      "CREATE FUNCTION",
      "CREATE OR REPLACE FUNCTION",
    );
  f.branches({ "001.sql": before }, { "002.sql": migrate }, { note: "ok" });
  const r = audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  // The SQL is target-only. It cannot cover the unrelated incoming note.
  assert.equal(r.verdict, "INCOMPLETE");
  assert.equal(r.impact.applicable, 0);
  assert.deepEqual(r.gaps, ["No applicable impact comparison for the changed scope."]);
  assert.ok(
    r.impact.checks.some((x) => x.kind === "sql" && x.file === "002.sql"),
  );
  assert.ok(
    !r.impact.checks.some(
      (x) => x.kind === "sql" && x.states.candidate === "fail",
    ),
  );
});
test("inline template schemas are isolated by query receiver", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches(
    { "001.sql": schema },
    {
      "local.ts":
        "db.exec(`CREATE TABLE jobs(x int); CREATE TABLE members(z int);`); db.query('INSERT INTO jobs VALUES(1)');",
    },
    { note: "ok" },
  );
  const r = audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  });
  // The SQL is target-only. It cannot cover the unrelated incoming note.
  assert.equal(r.verdict, "INCOMPLETE");
  assert.equal(r.impact.applicable, 0);
  assert.deepEqual(r.gaps, ["No applicable impact comparison for the changed scope."]);
  assert.ok(
    r.impact.checks.some(
      (x) =>
        x.kind === "sql" &&
        x.producer === "local.ts" &&
        x.states.candidate === "pass",
    ),
  );
});
test("conditional constraint definitions check named columns without assuming the branch ran", () => {
  const guard = (col) =>
    "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='pair') THEN ALTER TABLE jobs ADD CONSTRAINT pair UNIQUE(" +
    col +
    "); END IF; END $$;";
  assert.deepEqual(inspect(guard("id"), false).gaps, []);
  assert.ok(
    inspect(guard("missing"), false).gaps.includes("Unknown SQL column"),
  );
});
test("conditional REVOKE is a permission review and dynamic DDL remains unresolved", () => {
  const rows = [],
    gaps = [];
  sql(
    schema +
      "DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON jobs FROM anon; END IF; END $$;",
    () => {},
    new Map(),
    "m.sql",
    (x) => gaps.push(x),
    undefined,
    (x) => rows.push(x),
  );
  assert.deepEqual(gaps, []);
  assert.ok(
    rows.some(
      (x) => x.kind === "privilege" && x.table === "jobs" && x.conditional,
    ),
  );
  assert.ok(inspect("EXECUTE format('DROP TABLE %I',t);").gaps.length);
});

test("a literal in the routine header cannot obscure the dollar-quoted body", () => {
  const issues = [],
    calls = [];
  sql(
    schema +
      "CREATE FUNCTION fn() RETURNS trigger SET search_path = '' AS $$ BEGIN UPDATE jobs SET state='x'; RETURN NEW; END $$ LANGUAGE plpgsql;",
    (k, n, x) => calls.push(n),
    new Map(),
    "m.sql",
    (x) => issues.push(x),
  );
  assert.deepEqual(issues, []);
  assert.deepEqual(calls, ["jobs"]);
});
test("a typed JSON record copy must match the entire target and its source alias", () => {
  const stmt =
    "INSERT INTO jobs SELECT (jsonb_populate_record(NULL::jobs, to_jsonb(s) || $2::jsonb)).* FROM jobs s WHERE id=$1;";
  fields(stmt, { jobs: ["id", "owner", "state"] }, false);
  for (const bad of [
    stmt.replace("::jobs", "::people"),
    stmt.replace("to_jsonb(s)", "to_jsonb(x)"),
  ])
    assert.ok(inspect(bad, false).gaps.length);
});
test("writes using nonliteral SQL, ambiguous bindings or a partial conflict clause cannot pass", () => {
  for (const bad of [
    "INSERT INTO jobs(id) VALUES(1) ON CONFLICT (id) DO UPDATE SET state=;",
    "UPDATE jobs SET id=1 WHERE;",
    "INSERT INTO jobs(id) SELECT * FROM people;",
    "INSERT INTO jobs(id) VALUES(unknown);",
    "DELETE FROM jobs USING teams WHERE id=1;",
  ])
    assert.ok(inspect(bad, false).gaps.length, bad);
});

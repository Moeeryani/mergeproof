import test from "node:test";
import assert from "node:assert/strict";
import { sql } from "../skills/mergeproof/scripts/contract-data.mjs";

function inspect(source) {
  const tables = new Map(),
    gaps = [],
    reviews = [],
    facts = [];
  sql(
    source,
    (kind, name, data) => facts.push({ kind, name, ...data }),
    tables,
    "migration.sql",
    (x) => gaps.push(x),
    undefined,
    (x) => reviews.push(x),
  );
  return { tables, gaps, reviews, facts };
}
const initial = "CREATE TABLE jobs(id uuid, amount numeric(10,2), title text);";
test("constraints never become columns, even with quoted identifiers and commas", () => {
  const r = inspect(
    initial +
      `ALTER TABLE "jobs" DROP CONSTRAINT IF EXISTS old_check,
 ADD CONSTRAINT valid CHECK (title IN ('a;b','c,d')), ADD CONSTRAINT pair UNIQUE(id,title);
 ALTER TABLE jobs DROP CONSTRAINT valid;`,
  );
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(
    [...r.tables.get("jobs").fields.keys()],
    ["id", "amount", "title"],
  );
  assert.ok(r.reviews.some((x) => x.kind === "constraint"));
});
test("validate local and referenced composite key columns", () => {
  const fk =
    "ALTER TABLE jobs ADD CONSTRAINT link FOREIGN KEY (id,title) REFERENCES jobs(id,title);";
  const ok = inspect(initial + fk);
  assert.deepEqual(ok.gaps, []);
  assert.ok(
    ok.facts.some((x) => x.kind === "sql" && x.read?.includes("title")),
  );
  for (const bad of [
    fk.replace("id,title", "missing,title"),
    fk.replace("jobs(id,title)", "jobs(id,missing)"),
    "ALTER TABLE jobs ADD CONSTRAINT pair UNIQUE(id,missing);",
  ]) {
    assert.ok(inspect(initial + bad).gaps.includes("Unknown SQL column"));
  }
});
test("qualified names and ONLY resolve independently of the default search path", () => {
  const r = inspect(
    initial +
      `CREATE TABLE "x"."jobs"(id uuid);
 ALTER TABLE ONLY x.jobs ADD COLUMN amount numeric(12,2);
 ALTER TABLE x.jobs ENABLE ROW LEVEL SECURITY;
 SELECT amount FROM x.jobs;`,
  );
  assert.deepEqual(r.gaps, []);
  assert.equal(r.tables.get("x.jobs").fields.size, 2);
  assert.equal(r.tables.get("jobs").fields.size, 3);
  assert.ok(r.facts.some((x) => x.name === "x.jobs" && x.kind === "sql"));
  assert.ok(
    r.reviews.some((x) => x.table === "x.jobs" && x.kind === "row-security"),
  );
});
test("type changes, defaults and nullability preserve the actual column type", () => {
  const r = inspect(
    initial +
      `ALTER TABLE jobs ALTER COLUMN amount TYPE decimal(12,2) USING round(amount,2), ALTER COLUMN title DROP NOT NULL, ADD COLUMN active boolean;
 ALTER TABLE jobs ALTER COLUMN title SET DEFAULT 'z';`,
  );
  assert.deepEqual(r.gaps, []);
  const fields = r.tables.get("jobs").fields;
  assert.equal(fields.get("amount").type, "decimal");
  assert.equal(fields.get("title").type, "text");
  assert.equal(fields.get("active").type, "boolean");
});
test("invalid grouped actions do not partly mutate the model", () => {
  for (const tail of [
    "DROP COLUMN absent",
    "ADD CONSTRAINT bad CHECK (id IS NOT NULL",
    "UNSUPPORTED xyz",
  ]) {
    const r = inspect(
      initial + "ALTER TABLE jobs DROP COLUMN title, " + tail + ";",
    );
    assert.ok(r.gaps.length);
    assert.ok(r.tables.get("jobs").fields.has("title"));
  }
});
test("procedural statements cannot silently change a relation or leak SQL literals", () => {
  const r = inspect(
    initial + "DO $body$ BEGIN PERFORM 1; DROP TABLE jobs; END $body$;",
  );
  assert.ok(r.tables.has("jobs"));
  assert.ok(r.gaps.includes("Unsupported SQL procedural body"));
});
test("ambiguous tables cannot overwrite a previously recognized definition", () => {
  const r = inspect(initial + "CREATE TABLE jobs(other text);");
  assert.ok(r.gaps.includes("Ambiguous SQL table"));
  assert.ok(r.tables.get("jobs").fields.has("title"));
});

test("trigger controls and standalone calls need review without changing column shape", () => {
  const r = inspect(
    initial +
      "ALTER TABLE jobs DISABLE TRIGGER guard; SELECT pg_advisory_xact_lock(123);",
  );
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(
    r.reviews.map((x) => x.kind),
    ["trigger", "function-call"],
  );
});
test("schema-neutral functions get separate review while dynamic SQL stays incomplete", () => {
  const r = inspect(
    "CREATE FUNCTION noop() RETURNS void AS $$ BEGIN RETURN; END $$ LANGUAGE plpgsql;",
  );
  assert.deepEqual(r.gaps, []);
  assert.ok(r.reviews.some((x) => x.kind === "procedure"));
  assert.ok(
    inspect("DO $$ BEGIN EXECUTE 'DROP TABLE jobs'; END $$;").gaps.length,
  );
  assert.ok(inspect("SELECT foo(a) FROM jobs;").gaps.length);
});
test("column provider survives a separate change to a row policy", () => {
  const tables = new Map();
  for (const [file, source] of [
    ["a.sql", initial],
    ["b.sql", "ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;"],
  ])
    sql(
      source,
      () => {},
      tables,
      file,
      assert.fail,
      undefined,
      () => {},
    );
  assert.equal(tables.get("jobs").file, "a.sql");
});

test("keywords in SQL literals, comments and DISTINCT FROM are not nested queries", () => {
  const r = inspect(
    "CREATE FUNCTION changed() RETURNS trigger AS $body$ BEGIN -- DROP TABLE jobs;\n IF NEW.title IS DISTINCT FROM OLD.title THEN RAISE EXCEPTION 'SELECT from jobs'; END IF; RETURN NEW; END $body$ LANGUAGE plpgsql;",
  );
  assert.deepEqual(r.gaps, []);
  const query = inspect("DO $$ BEGIN PERFORM id FROM jobs; END $$;");
  assert.ok(query.gaps.includes("Unverified SQL procedural queries"));
});
test("guarded constraint DDL checks its columns without applying conditional schema mutations", () => {
  const guard = (key) =>
    "DO $$ BEGIN ALTER TABLE jobs ADD CONSTRAINT pair UNIQUE(id," +
    key +
    "); EXCEPTION WHEN duplicate_object THEN NULL; END $$;";
  const ok = inspect(initial + guard("title"));
  assert.deepEqual(ok.gaps, []);
  assert.ok(ok.reviews.some((x) => x.kind === "constraint" && x.conditional));
  assert.ok(
    inspect(initial + guard("absent")).gaps.includes("Unknown SQL column"),
  );
});

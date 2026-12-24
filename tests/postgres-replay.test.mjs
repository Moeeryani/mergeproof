import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";

const migration =
  "DO $$ BEGIN CREATE TABLE IF NOT EXISTS staff (id int); END $$;";
const probe = "SELECT current_database(), current_user;";
const files = {
  "001.sql": migration,
  "002.sql": "ALTER TABLE staff ADD COLUMN active boolean;",
  "check.sql": probe,
};
function fixture(t, extra = {}) {
  const f = repo();
  t.after(f.close);
  f.branches(
    { ...files, ...extra },
    { "app.js": "export const a=2;" },
    { "b.js": "export const b=1;" },
  );
  const run = (postgresReplay) =>
    audit("feature", "main", {
      cwd: f.cwd,
      impact: true,
      evidence: true,
      postgresReplay,
    });
  const base = run();
  const plan = {
    refs: [...new Set([base.base, base.source, base.target, base.tree])],
    migrations: [
      { file: "001.sql", text: migration, observe: ["staff"] },
      { file: "002.sql", text: files["002.sql"] },
    ],
    probes: [{ file: "check.sql", text: probe }],
    variants: [{ name: "empty" }, { name: "legacy" }],
  };
  for (const v of plan.variants) v.check = () => true;
  return { run, base, plan };
}
class Engine {
  async exec(text) {
    return [{ rows: [{}] }];
  }
  async query() {
    return {
      rows: [
        { name: "staff", column_name: "id", type: "int4", schema: "public" },
      ],
    };
  }
  async close() {}
}
async function replay(plan, engine = Engine) {
  const { replayPostgres } =
    await import("../skills/mergeproof/scripts/postgres-replay.mjs");
  return replayPostgres(engine, [plan]);
}
test("all snapshots require a successful isolated replay and matching observed columns", async (t) => {
  const { base, run, plan } = fixture(t);
  assert.equal(base.verdict, "INCOMPLETE");
  const verified = run(await replay(plan));
  // The SQL receipt verifies migrations, not the incoming b.js change.
  assert.equal(verified.verdict, "INCOMPLETE");
  assert.deepEqual(verified.gaps, ["No applicable impact comparison for the changed scope."]);
  assert.equal(verified.impact.postgresReplay.candidate.variants.length, 2);
  assert.equal(run().verdict, "INCOMPLETE");
});
test("a JSON object cannot impersonate replay evidence", (t) => {
  const { run } = fixture(t);
  assert.ok(run({}).gaps.some((g) => g.includes("PostgreSQL replay")));
});
test("stale SQL or an omitted snapshot cannot complete coverage", async (t) => {
  const { run, plan } = fixture(t);
  plan.migrations[0].text += " -- changed";
  assert.equal(run(await replay(plan)).verdict, "INCOMPLETE");
  plan.migrations[0].text = migration;
  plan.refs.pop();
  assert.equal(run(await replay(plan)).verdict, "INCOMPLETE");
});
test("failure in the second variant aborts the entire replay and closes both databases", async (t) => {
  const { plan } = fixture(t);
  let count = 0;
  class Failed extends Engine {
    async exec(s) {
      if (count === 1 && s === probe) throw Error("probe failed");
      return super.exec(s);
    }
    async close() {
      count++;
    }
  }
  await assert.rejects(replay(plan, Failed), /probe failed/);
  assert.equal(count, 2);
});
test("divergent schema paths or missing observed columns cannot be combined", async (t) => {
  const { plan } = fixture(t);
  let count = 0;
  class Drift extends Engine {
    async query() {
      return count++
        ? {
            rows: [
              {
                name: "staff",
                column_name: "other",
                type: "text",
                schema: "public",
              },
            ],
          }
        : super.query();
    }
  }
  await assert.rejects(replay(plan, Drift), /diverg/i);
  class Empty extends Engine {
    async query() {
      return { rows: [] };
    }
  }
  await assert.rejects(replay(plan, Empty), /missing/i);
});
test("unexecuted probes retain their gaps", async (t) => {
  const { run, plan } = fixture(t);
  plan.probes = [];
  const r = run(await replay(plan));
  assert.ok(r.gaps.some((g) => g.includes("check.sql")));
});

test("execution without assertions leaves anonymous blocks and probes unverified", async (t) => {
  const { run, plan } = fixture(t);
  delete plan.variants[1].check;
  const result = run(await replay(plan));
  for (const file of ["001.sql", "check.sql"])
    assert.ok(result.gaps.some((g) => g.includes(file)));
});
test("stored dynamic SQL still needs verification after definition", async (t) => {
  const text =
    "CREATE FUNCTION later() RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE 'SELECT 1'; END $$;";
  const { run, plan } = fixture(t, { "003.sql": text });
  plan.migrations.push({ file: "003.sql", text });
  assert.ok(run(await replay(plan)).gaps.some((g) => g.includes("003.sql")));
});

test("alternate migrations inherit the schema at insertion without leaking changes", async (t) => {
  const text = "ALTER TABLE staff ADD COLUMN active boolean;";
  const { run, plan } = fixture(t, { "legacy.sql": text });
  plan.variants[1].extra = [{ file: "legacy.sql", text, before: "002.sql" }];
  const ok = run(await replay(plan));
  // The SQL receipt verifies migrations, not the incoming b.js change.
  assert.equal(ok.verdict, "INCOMPLETE");
  assert.deepEqual(ok.gaps, ["No applicable impact comparison for the changed scope."]);
  assert.deepEqual(ok.impact.postgresReplay.candidate.alternate, [
    "legacy.sql",
  ]);
  plan.variants[1].extra[0].before = "001.sql";
  assert.ok(run(await replay(plan)).gaps.some((g) => g.includes("legacy.sql")));
});

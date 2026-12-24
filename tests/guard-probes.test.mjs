import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
function fixture(t, files) {
  const f = repo();
  t.after(f.close);
  f.branches(
    files,
    { "a.js": "export const a=1;" },
    { "b.js": "export const b=1;" },
  );
  const run = (guardEvidence) =>
    audit("feature", "main", {
      cwd: f.cwd,
      deep: true,
      evidence: true,
      guardEvidence,
    });
  return { run, r: run() };
}
test("pytest package constants resolve with an explicit local root", (t) => {
  const files = {
    "svc/app/__init__.py": "",
    "svc/app/config.py": "SMALL = 30\nLARGE = 200\n",
    "svc/tests/test_a.py":
      "from app.config import SMALL, LARGE\nassert SMALL < LARGE\n",
  };
  assert.equal(
    fixture(t, files).r.semantic.rules[0].states.candidate,
    "unknown",
  );
  const pyproject = '[tool.pytest.ini_options]\npythonpath = ["."]\n';
  assert.equal(
    fixture(t, { ...files, "svc/pyproject.toml": pyproject }).r.semantic
      .rules[0].states.candidate,
    "pass",
  );
});
test("guard outcomes require both branches and the exact file in each revision", async (t) => {
  const file = "limit.ts",
    text =
      "const LIMIT=20;\nconst queue: number[]=[];\nfunction add(){if(queue.length>=LIMIT)throw Error();queue.push(0);}";
  const { run, r } = fixture(t, { [file]: text });
  const rule = r.semantic.rules[0];
  assert.equal(rule.states.candidate, "unknown");
  const { probeGuards } =
    await import("../skills/mergeproof/scripts/guard-probes.mjs");
  const spec = {
    ...rule,
    text,
    refs: [...new Set([r.base, r.source, r.target, r.tree])],
    cases: [
      { left: 19, right: 20 },
      { left: 20, right: 20 },
    ],
    accepts: ({ left }) => left < 20,
  };
  await assert.rejects(
    probeGuards([{ ...spec, cases: spec.cases.slice(1) }]),
    /both/,
  );
  await assert.rejects(
    probeGuards([{ ...spec, accepts: () => true }]),
    /outcome/,
  );
  const checked = run(await probeGuards([spec])).semantic.rules[0];
  assert.equal(checked.states.candidate, "pass");
  assert.equal(checked.staticStates.candidate, "unknown");
  assert.equal(
    run(await probeGuards([{ ...spec, text: text + " " }])).semantic.rules[0]
      .states.candidate,
    "unknown",
  );
  assert.equal(run({}).semantic.rules[0].states.candidate, "unknown");
});

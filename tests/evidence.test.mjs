import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  audit,
  evaluate,
  compareEnvironments,
} from "../skills/mergeproof/scripts/audit.mjs";
import { attribution } from "../skills/mergeproof/scripts/evidence.mjs";
import { html, summary } from "../skills/mergeproof/scripts/report.mjs";
import { risk, sarif } from "../skills/mergeproof/scripts/outputs.mjs";
import { repo, scenario, domains } from "../benchmark/fixtures.mjs";

const cli = fileURLToPath(
  new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
);
function run(cwd, ...args) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
}
function states(pattern) {
  return Object.fromEntries(
    ["base", "target", "source", "candidate"].map((key, i) => [
      key,
      pattern[i] === "p" ? "pass" : pattern[i] === "f" ? "fail" : "unknown",
    ]),
  );
}
const base = {
  base: "b",
  target: "t",
  source: "s",
  tree: "c",
  findings: [],
  verdict: "REVIEW",
  gaps: [],
  conflicts: [],
  checks: [],
};
const warning = {
  rule: "field-drift",
  level: "review",
  file: "cart.json",
  message: "currency changed",
};

test("attribute all 16 binary snapshot patterns and keep unavailable observations unknown", () => {
  for (const [pattern, name] of Object.entries({
    pppp: "passing",
    pppf: "merge-induced",
    ppfp: "masked",
    ppff: "source-specific",
    pfpp: "masked",
    pfpf: "target-specific",
    pffp: "masked",
    pfff: "both-parents",
    fppp: "resolved",
    fppf: "reintroduced",
    fpfp: "masked",
    fpff: "source-specific",
    ffpp: "masked",
    ffpf: "target-specific",
    fffp: "masked",
    ffff: "pre-existing",
    xppf: "unknown",
    ppxf: "unknown",
    pppx: "unknown",
  }))
    assert.equal(attribution(states(pattern)), name, pattern);
  assert.equal(
    attribution({
      base: "absent",
      target: "one",
      source: "one",
      candidate: "duplicate",
    }),
    "merge-induced",
  );
  assert.equal(
    attribution({ ...states("pppf"), source: "not-required" }),
    "unknown",
  );
});

test("legacy stays REVIEW while evidence mode permits scoped PASS and preserves manual checks", (t) => {
  const f = scenario(domains[0], 8);
  t.after(f.close);
  const legacy = audit("feature", "main", { cwd: f.cwd });
  assert.equal(legacy.verdict, "REVIEW");
  assert.equal(legacy.decision, undefined);
  const r = audit("feature", "main", { cwd: f.cwd, evidence: true });
  assert.equal(r.verdict, "PASS");
  assert.equal(r.decision.coverage.complete, true);
  assert.equal(r.decision.comparisons[0].attribution, "passing");
  assert.match(summary(r), /40 unverified manual checks/);
  assert.match(html(r), /selected scope checked/);
  const task = run(f.cwd, "audit", "feature", "main", "--evidence", "--json");
  assert.equal(task.status, 0, task.stderr);
  assert.equal(JSON.parse(task.stdout).verdict, "PASS");
  writeFileSync(join(f.cwd, "untracked"), "local edits");
  const dirty = run(f.cwd, "audit", "feature", "main", "--evidence", "--json");
  assert.equal(dirty.status, 3);
  assert.equal(JSON.parse(dirty.stdout).verdict, "INCOMPLETE");
});

test("an explicit broken contract cannot be suppressed, even when coverage is incomplete", (t) => {
  const f = scenario(domains[0], 0);
  t.after(f.close);
  const r = audit("feature", "main", { cwd: f.cwd, evidence: true });
  const signal = r.decision.signals[0];
  assert.equal(signal.evidence, "E3");
  assert.equal(signal.attribution, "merge-induced");
  assert.equal(signal.severity, "error");
  const retry = evaluate(
    { ...r, gaps: ["truncated"] },
    { suppress: [signal.fingerprint] },
  );
  assert.equal(retry.verdict, "BLOCK");
  assert.equal(retry.decision.coverage.complete, false);
  assert.equal(retry.decision.signals[0].suppressed, false);
  assert.equal(retry.decision.legacyVerdict, "BLOCK");
});

test("policy uses stable exact identities and preserves the raw observation list", () => {
  const r = { ...base, findings: [warning, { ...warning }] };
  const first = evaluate(r);
  assert.equal(first.verdict, "REVIEW");
  assert.equal(first.decision.signals.length, 1);
  const { fingerprint, indices, evidence } = first.decision.signals[0];
  assert.deepEqual(indices, [0, 1]);
  assert.equal(evidence, "E1");
  assert.match(fingerprint, /^[0-9a-f]{64}$/);
  const policy = { suppress: [fingerprint], blockOnReview: true };
  const second = evaluate(
    {
      ...r,
      tree: "next",
      findings: [{ message: warning.message, ...warning }],
    },
    policy,
  );
  assert.equal(second.verdict, "PASS");
  assert.equal(second.findings.length, 1);
  assert.equal(second.decision.signals[0].suppressed, true);
  assert.equal(risk(second).priority, "routine");
  assert.equal(
    evaluate({ ...r, findings: [{ ...warning, file: "other.json" }] }, policy)
      .verdict,
    "BLOCK",
  );
  assert.equal(
    evaluate({ ...r, gaps: ["unreadable"] }, policy).verdict,
    "INCOMPLETE",
  );
  assert.equal(
    evaluate({ ...r, findings: [{ ...warning, states: states("pxpf") }] })
      .decision.signals[0].evidence,
    "E0",
  );
  assert.equal(r.decision, undefined);
});

test("every base contributes to coverage, including parser exclusions", () => {
  for (const partial of [
    { semantic: { diagnostics: [{}] } },
    { semantic: { nonModules: [{}] } },
    { semantic: { legacyPrint: [{}] } },
    { semantic: { skipped: 1 } },
    { discovery: { skipped: 1 } },
    { gaps: ["truncated"] },
  ]) {
    const r = evaluate({
      ...base,
      baseReports: [base, { ...base, base: "other", ...partial }],
    });
    assert.equal(r.verdict, "INCOMPLETE");
    assert.equal(r.decision.coverage.views[1].complete, false);
  }
});

test("CLI explicitly opts into stricter policy, signals and suppression", () => {
  const demo = (...args) => run(process.cwd(), "demo", "--json", ...args);
  const r = JSON.parse(demo("--evidence").stdout);
  const signal = r.decision.signals[0];
  assert.equal(signal.evidence, "E2");
  assert.equal(signal.severity, "warning");
  const strict = demo("--evidence", "--block-on-review");
  assert.equal(strict.status, 1);
  assert.equal(JSON.parse(strict.stdout).verdict, "BLOCK");
  const suppressed = demo("--evidence", "--suppress", signal.fingerprint);
  assert.equal(suppressed.status, 0);
  assert.equal(JSON.parse(suppressed.stdout).verdict, "PASS");
  assert.equal(demo("--block-on-review").status, 3);
  assert.equal(demo("--evidence", "--suppress", "*").status, 3);
  for (const value of [
    null,
    [],
    { allow: true },
    { suppress: "all" },
    { blockOnReview: 1 },
  ])
    assert.throws(() => evaluate(base, value), /Invalid evidence policy/);
  assert.throws(
    () => audit("x", "y", { policy: {} }),
    /requires evidence mode/,
  );
});

test("a simulated conflict retains CLI status 2", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches({ a: "1" }, { a: "2" }, { a: "3" });
  const result = run(f.cwd, "audit", "feature", "main", "--evidence", "--json");
  assert.equal(result.status, 2);
  const r = JSON.parse(result.stdout);
  assert.equal(r.verdict, "CONFLICT");
  assert.equal(r.decision.coverage.complete, false);
});

test("only repeated comparable runs distinguish environment-dependent outcomes", () => {
  function check(image, pattern) {
    const values = states(pattern);
    return {
      ...base,
      runtime: {
        image,
        test: "test.py",
        runner: "pytest",
        states: values,
        attempts: Object.fromEntries(
          Object.entries(values).map(([k, v]) => [k, [v, v]]),
        ),
      },
    };
  }
  const a = check("sha256:a", "pppf"),
    b = check("sha256:b", "pppp");
  a.findings = [
    {
      ...warning,
      rule: "runtime-test",
      file: "test.py",
      states: a.runtime.states,
    },
  ];
  assert.equal(evaluate(a).decision.signals[0].evidence, "E4");
  assert.equal(compareEnvironments(a, b), "environment-dependent");
  assert.equal(compareEnvironments(a, check("sha256:b", "pppf")), "consistent");
  assert.equal(compareEnvironments(a, { ...b, tree: "other" }), "unknown");
  assert.equal(
    compareEnvironments(a, check("repo@sha256:a", "pppp")),
    "unknown",
  );
  a.runtime.attempts.source.pop();
  assert.equal(compareEnvironments(a, b), "unknown");
  assert.equal(evaluate(a).decision.signals[0].evidence, "E3");
});

test(
  "repeat the same unittest against two reviewed Python images",
  {
    skip: process.env.MERGEPROOF_DOCKER !== "1" || !process.env.MP_PYTEST,
  },
  (t) => {
    const f = repo();
    t.after(f.close);
    // Only the candidate depends on the optional package.
    f.branches(
      {
        "test_env.py": `import pathlib, unittest
class Check(unittest.TestCase):
    def test_environment(self):
        if pathlib.Path("left").exists() and pathlib.Path("right").exists():
            import pytest
`,
      },
      { left: "on" },
      { right: "on" },
    );
    const options = {
      cwd: f.cwd,
      evidence: true,
      check: "test_env.py",
      runner: "unittest",
      repeat: 2,
    };
    const plain = audit("feature", "main", options);
    const extra = audit("feature", "main", {
      ...options,
      image: process.env.MP_PYTEST,
    });
    assert.equal(plain.verdict, "BLOCK");
    assert.equal(plain.decision.signals[0].evidence, "E4");
    assert.equal(extra.verdict, "PASS");
    assert.equal(compareEnvironments(plain, extra), "environment-dependent");
  },
);

test("a dynamic candidate guard is unverified even when the syntax parses", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches(
    { "a.js": "const a=2,b=4;if(a>b)throw Error()" },
    {},
    { "a.js": "const a=f(),b=4;if(a>b)throw Error()" },
  );
  const r = audit("feature", "main", {
    cwd: f.cwd,
    deep: true,
    evidence: true,
  });
  assert.equal(r.verdict, "INCOMPLETE");
  assert.equal(r.decision.coverage.views[0].unresolved, 1);
  assert.match(summary(r), /unresolved candidate rules: 1/);
  assert.equal(sarif(r).runs[0].properties.coverageComplete, false);
});

test("SARIF links grouped warnings to exact external suppressions", () => {
  const r = { ...base, findings: [warning, warning] };
  const { fingerprint } = evaluate(r).decision.signals[0];
  const run = sarif(evaluate(r, { suppress: [fingerprint] })).runs[0];
  assert.equal(run.results.length, 1);
  assert.equal(run.results[0].properties.observations, 2);
  assert.equal(
    run.results[0].partialFingerprints["mergeproof/v1"],
    fingerprint,
  );
  assert.equal(run.results[0].suppressions[0].kind, "external");
  assert.equal(sarif(r).runs[0].results.length, 2);
});

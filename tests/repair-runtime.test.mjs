import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { repair } from "../skills/mergeproof/scripts/audit.mjs";

for (const runner of [
  "node",
  "unittest",
  "pytest",
  "phpunit",
  "jest",
  "vitest",
]) {
  const image = process.env["MP_" + runner.toUpperCase()];
  const enabled =
    process.env.MERGEPROOF_DOCKER === "1" &&
    (["node", "unittest"].includes(runner) || !!image);
  test(
    "application regression across five snapshots in " + runner,
    { skip: !enabled },
    async (t) => {
      const f = repo();
      t.after(f.close);
      const [adapter, source] = ["unittest", "pytest"].includes(runner)
        ? [
            "cart.py",
            `import json, pathlib
def accepts(charge):
    return charge <= json.loads(pathlib.Path("provider.json").read_text())["limit"]
`,
          ]
        : runner === "phpunit"
          ? [
              "cart.php",
              `<?php
return fn($charge) => $charge <= json_decode(file_get_contents("provider.json"))->limit;
`,
            ]
          : [
              "cart.cjs",
              `exports.accepts=charge=>charge <= require("./provider.json").limit;
`,
            ];
      f.branches(
        {
          [adapter]: source,
          "package.json": {},
          "consumer.json": { charge: 100 },
          "provider.json": { limit: 108 },
          ".mergeproof.json": {
            rules: [
              {
                op: "lte",
                id: "payment",
                left: { file: "consumer.json", pointer: "/charge" },
                right: { file: "provider.json", pointer: "/limit" },
              },
            ],
          },
        },
        { "consumer.json": { charge: 106 } },
        { "provider.json": { limit: 102 } },
      );
      const r = await repair("feature", "main", {
        cwd: f.cwd,
        runner,
        image,
        adapter,
        verify: true,
      });
      assert.equal(
        r.status,
        "verified",
        JSON.stringify([r.before.coverage, r.after.findings, r.runtime]),
      );
      assert.deepEqual(r.runtime.states, {
        base: "pass",
        target: "pass",
        source: "pass",
        candidate: "fail",
        repaired: "pass",
      });
      for (const [name, state] of Object.entries(r.runtime.states))
        assert.deepEqual(r.runtime.attempts[name], [state, state]);
      assert.equal(r.verdict, "PASS");
    },
  );
}

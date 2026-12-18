import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pythonCommand } from "../skills/mergeproof/scripts/python.mjs";
import { repo } from "../benchmark/fixtures.mjs";

const script = fileURLToPath(new URL("../scripts/check-candidate.py", import.meta.url));
const root = fileURLToPath(new URL("..", import.meta.url));

for (const [name, expected, code] of [
  ["clean", "PASS", 0],
  ["contract", "BLOCK", 1],
  ["conflict", "CONFLICT", 2],
  ["dirty", "INCOMPLETE", 3],
]) {
  test("candidate comparison with Git · " + name, (t) => {
    const f = repo();
    t.after(f.close);
    f.branches(
      {
        ".mergeproof.json": {
          rules: [
            {
              id: "price-limit",
              op: "lte",
              left: { file: "cart.json", pointer: "/price" },
              right: { file: "bank.json", pointer: "/limit" },
            },
          ],
        },
        "cart.json": { price: 100 },
        "bank.json": { limit: 108 },
      },
      { "cart.json": { price: 106 } },
      name === "conflict"
        ? { "cart.json": { price: 99 } }
        : { "bank.json": { limit: name === "contract" ? 102 : 107 } },
    );
    if (name === "dirty") writeFileSync(join(f.cwd, "untracked"), "local");
    const before = f.git("show-ref");
    const status = f.git("status", "--porcelain");
    const result = spawnSync(
      pythonCommand(),
      [script, root, "feature", "main"],
      { cwd: f.cwd, encoding: "utf8" },
    );
    assert.ifError(result.error);
    assert.equal(result.status, code, result.stderr + result.stdout);
    const summary = JSON.parse(result.stdout);
    assert.equal(summary.source, f.git("rev-parse", "feature"));
    assert.equal(summary.target, f.git("rev-parse", "main"));
    assert.deepEqual(
      summary.checks.map((c) => [c.command, c.verdict]),
      [["audit", expected], ["scan", expected]],
    );
    assert.equal(f.git("show-ref"), before);
    assert.equal(f.git("status", "--porcelain"), status);
  });
}

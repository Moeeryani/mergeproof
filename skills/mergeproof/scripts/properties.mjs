// Standalone, explicitly invoked adapters. Only pass validated numeric domains
// to optional libraries. No repository, policy or test code is loaded.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { pythonCommand } from "./python.mjs";

function domain(pair) {
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    !pair.every(Number.isSafeInteger) ||
    pair[0] > pair[1]
  )
    throw Error("Expected an inclusive safe integer interval");
  return pair;
}

async function search(backend, cases) {
  if (backend === "fast-check") {
    const fc = await import("fast-check");
    return cases.map(([[min, max], [lo, hi]]) => {
      const result = fc.check(
        fc.property(fc.integer({ min, max }), (x) => lo <= x && x <= hi),
        { seed: 42, numRuns: 100, examples: [[min], [max]] },
      );
      return result.failed ? result.counterexample[0] : null;
    });
  }
  const run = spawnSync(
    pythonCommand(),
    [
      "-I",
      "-B",
      fileURLToPath(new URL("./properties.py", import.meta.url)),
      backend,
    ],
    { input: JSON.stringify(cases), encoding: "utf8", timeout: 60000 },
  );
  if (run.status !== 0)
    throw Error(
      run.error?.message ??
        run.stderr.trim().split("\n").at(-1) ??
        "Python adapter failed",
    );
  return JSON.parse(run.stdout);
}

try {
  const [backend, file, ...extra] = process.argv.slice(2);
  if (
    !["fast-check", "hypothesis", "z3"].includes(backend) ||
    !file ||
    extra.length
  )
    throw Error("Expected fast-check|hypothesis|z3 REPORT.json");
  const report = JSON.parse(readFileSync(file, "utf8"));
  const rows = (report.baseReports ?? [report]).flatMap((view) =>
    (view.properties ?? []).map((p) => ({ ...p, base: view.base })),
  );
  if (!rows.length || rows.length > 200)
    throw Error("Expected 1–200 integer properties from --counterexamples");
  const cases = rows.map((p) => [domain(p.offered), domain(p.accepted)]);
  const values = await search(backend, cases);
  if (!Array.isArray(values) || values.length !== rows.length)
    throw Error("Incomplete adapter result");
  const results = values.map((witness, i) => {
    const [[min, max], [lo, hi]] = cases[i];
    const { id, base } = rows[i];
    // For closed intervals a missing witness can be checked exactly too.
    if (
      witness === null
        ? min < lo || max > hi
        : !Number.isSafeInteger(witness) ||
          witness < min ||
          witness > max ||
          (lo <= witness && witness <= hi)
    )
      throw Error("Unverified property result at index " + i);
    return { base, id, witness };
  });
  console.log(JSON.stringify({ backend, results }, null, 2));
  if (results.some((p) => p.witness !== null)) process.exitCode = 1;
} catch (err) {
  console.error("MergeProof properties:", err.message);
  process.exitCode = 3;
}

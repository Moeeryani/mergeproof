// Development checks for the bounded evaluator in a trusted installation.
// No eval, dynamic fixture imports or upstream code execution.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const scripts = resolve(process.argv[2], "skills/mergeproof/scripts");
const load = (name) => import(pathToFileURL(resolve(scripts, name + ".mjs")));
const { javascript } = await load("javascript");
const { numericValue } = await load("numeric");

function compile(source) {
  const file = "limits.ts";
  const m = javascript(file, source);
  // Exercise the descriptor after the same JSON round trip as a stored model.
  const { getters, constants, values, standardMath } = JSON.parse(JSON.stringify(m));
  const model = { getters, constants, values, standardMath };
  const link = (file, key) => ({ file, key, model });
  return (inputs) => {
    Object.assign(values, inputs);
    return numericValue({ call: "read" }, file, link, () => model);
  };
}

let comparisons = 0;
for (const expression of [
  "Math.min(hi, Math.max(lo, x))",
  "Math.max(lo, Math.min(hi, x))",
  "x < lo ? lo : x > hi ? hi : x",
  "x >= hi ? hi : x <= lo ? lo : x",
]) {
  const result = compile([
    "const alias = input + delta;",
    "const adjust = (x: number) => x - offset;",
    "const clamp = (x: number) => " + expression + ";",
    "const read = () => clamp(adjust(alias));",
  ].join("\n"));
  for (const lo of [-4, -0.5, 0, 3]) {
    for (const width of [0, 0.5, 1, 12]) {
      const hi = lo + width;
      for (const input of new Set([lo - 1, lo, lo + 0.25, hi - 0.25, hi, hi + 1])) {
        for (const delta of [-2, 0, 2]) {
          for (const offset of [-1, 0, 1]) {
            const x = input + delta - offset;
            // Median of three finite numbers is an independent clamp oracle.
            const expected = [lo, x, hi].sort((a, b) => a - b)[1];
            assert.equal(result({ input, lo, hi, delta, offset }), expected);
            comparisons++;
          }
        }
      }
    }
  }
}

const sum = (n) => n === 1 ? "x" : "(" + sum(n / 2) + " + " + sum(n / 2) + ")";
const chain = (n, double = false) => {
  const rows = ["const a0 = x;"];
  for (let i = 1; i <= n; i++) {
    const a = "a" + (i - 1);
    rows.push("const a" + i + " = " + a + (double ? " + " + a : "") + ";");
  }
  return rows.join("\n") + "\nconst read = () => a" + n + ";";
};
const getter = (value) => "const read = () => " + value + ";";
const checks = [
  [getter(sum(16)), 16],
  [getter(sum(32)), undefined], // expression node limit
  [getter("x" + " + 1".repeat(11)), undefined], // expression depth
  [chain(5), 1],
  [chain(24), undefined], // resolution depth
  [chain(3, true), 8],
  [chain(7, true), undefined], // branching work limit
  [getter("1e308 + 1e308"), undefined],
  [getter("x > 0 ? x : missing"), 1],
  [getter("x < 0 ? x : missing"), undefined],
];
for (const [source, expected] of checks)
  assert.equal(compile(source)({ x: 1 }), expected, source);
console.log({ comparisons, controls: checks.length });

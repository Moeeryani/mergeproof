// Authored controls. Evaluate only hard-coded local arithmetic in Node.
// The code strings go to the parser and are never executed.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const scripts = resolve(process.argv[2], "skills/mergeproof/scripts");
const load = (name) => import(pathToFileURL(resolve(scripts, name + ".mjs")));
const { javascript } = await load("javascript");
const { numericValue } = await load("numeric");

const forms = [
  ["Math.floor((x * y + 1) / 2)", (x, y) => Math.floor((x * y + 1) / 2)],
  ["Math.abs(-x % y)", (x, y) => Math.abs(-x % y)],
  ["Math.round(x / y) * y", (x, y) => Math.round(x / y) * y],
  ["Math.trunc(+x * y)", (x, y) => Math.trunc(+x * y)],
  ["Math.ceil(x * 10) / 10", (x) => Math.ceil(x * 10) / 10],
  ["Math.min(Math.max(x * 2, 0), y)", (x, y) => Math.min(Math.max(x * 2, 0), y)],
  ["x < y ? x / 2 : y * 2", (x, y) => x < y ? x / 2 : y * 2],
  ["Math.min(x * 2, y + 1)", (x, y) => Math.min(x * 2, y + 1)],
];
let comparisons = 0, unknown = 0;
for (const [expr, calculate] of forms) {
  const file = "check.ts";
  const original = javascript(file, "const read = () => " + expr + ";");
  for (const model of [original, JSON.parse(JSON.stringify(original))]) {
    const link = (file, key) => ({ file, key, model });
    for (const x of [-1e20, -17, -1.005, -0.5, 0, 0.125, 1.005, 2, 3.14, 17, 1e20]) {
      for (const y of [-11, -2, -0.1, 0, 0.01, 1, 2, 19]) {
        Object.assign(model.values, { x, y });
        const actual = numericValue({ call: "read" }, file, link, () => model);
        const expected = calculate(x, y);
        if (Number.isFinite(expected)) {
          assert.equal(actual, expected, expr);
          comparisons++;
        } else {
          assert.equal(actual, undefined, expr);
          unknown++;
        }
      }
    }
  }
}
console.log({ comparisons, unknown });

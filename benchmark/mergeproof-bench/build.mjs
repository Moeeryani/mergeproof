import { build } from "./score.mjs";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const file = (name) => new URL(name, import.meta.url);
const score = build();
const data = JSON.stringify(score);
const render = readFileSync(file("dashboard.js"), "utf8");
const hash = createHash("sha256").update(render).digest("base64");
const html = readFileSync(file("template.html"), "utf8")
  .replace("@@HASH@@", hash)
  .replace("@@DATA@@", () => data.replaceAll("<", "\\u003c"))
  .replace("@@RENDER@@", () => render);
for (const [name, content] of [
  ["score.json", data + "\n"],
  ["index.html", html],
]) {
  if (process.argv.includes("--check"))
    assert(readFileSync(file(name), "utf8") === content, "Regenerate " + name);
  else writeFileSync(file(name), content);
}
console.table(
  score.scores.map(
    ({ cohort, rule, tp, fp, fn, tn, incomplete, unscored }) => ({
      cohort,
      rule,
      tp,
      fp,
      fn,
      tn,
      incomplete,
      unscored,
    }),
  ),
);
console.log(score.totals, score.comparisonSummary);

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { repo } from "./fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
const { project, tip } = JSON.parse(
  readFileSync(new URL("./public-pins.json", import.meta.url)),
).find((p) => p.project === "Shopify/dawn");
const cwd = resolve(
  process.argv[2] || "node_modules/.cache/mergeproof",
  "dawn",
);
const file = "config/settings_schema.json";
const input = JSON.parse(
  execFileSync("git", ["show", tip + ":" + file], { cwd, encoding: "utf8" }),
);
const cases = [];
for (const [i, section] of input.entries()) {
  for (const [j, s] of (section.settings ?? []).entries()) {
    if (
      s.type !== "range" ||
      !(s.step > 0 && s.default - s.min >= 2 * s.step) ||
      cases.length >= 20
    )
      continue;
    const field = (o) => o[i].settings[j];
    const change = (patch) => {
      const o = structuredClone(input);
      Object.assign(field(o), patch);
      return { [file]: o };
    };
    for (const safe of [false, true]) {
      const f = repo();
      try {
        const boundary = s.min + s.step;
        f.branches(
          { [file]: input },
          change({ min: boundary }),
          change({ default: safe ? boundary : s.min }),
        );
        const check = (ref) => {
          const {
            min,
            max,
            default: v,
          } = field(JSON.parse(f.git("show", ref + ":" + file)));
          return v >= min && v <= max;
        };
        assert(check("main") && check("feature"));
        const r = audit("feature", "main", { cwd: f.cwd, discover: true });
        f.git("merge", "--no-edit", "feature");
        assert.equal(f.git("rev-parse", "HEAD^{tree}"), r.tree);
        const expected = check("HEAD");
        assert.equal(expected, safe);
        const warnings = r.discovery.suggestions.filter(
          (p) => p.status === "combined-only",
        );
        const found = warnings.some(
          (p) =>
            p.left.pointer === "/" + i + "/settings/" + j + "/min" &&
            p.right.pointer === "/" + i + "/settings/" + j + "/default",
        );
        cases.push({ id: s.id, safe, found, warnings: warnings.length });
      } finally {
        f.close();
      }
    }
  }
}
assert.equal(cases.length, 20);
console.log(JSON.stringify({ project, tip, file, cases }, null, 2));
if (cases.some((x) => (x.safe ? x.warnings : !x.found))) process.exitCode = 1;

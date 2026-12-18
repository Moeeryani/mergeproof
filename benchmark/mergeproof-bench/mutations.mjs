import { repo } from "../fixtures.mjs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const cases = [
  "configured",
  "inferred",
  "unrelated",
  "js",
  "ts",
  "py",
  "dynamic",
  "yaml",
].flatMap((family) =>
  [-2, -1, 0, 1, 2].flatMap((delta) =>
    [false, true].map((reverse) => ({ family, delta, reverse })),
  ),
);

export function mutate({ family, delta, reverse }) {
  const f = repo();
  try {
    const code = ["js", "ts", "py", "dynamic"].includes(family);
    const declared = family === "configured";
    const ext =
      family === "dynamic"
        ? "js"
        : code
          ? family
          : family === "yaml"
            ? "yaml"
            : "json";
    const charge = "cart." + ext,
      limit = "provider." + ext;
    const field = (k, n) =>
      code
        ? (ext === "py" ? "" : "export const ") + k + " = " + n + "\n"
        : ext === "yaml"
          ? k + ": " + n + "\n"
          : { [k]: n };
    const a = (n) => ({ [charge]: field("charge", n) }),
      b = (n) => ({ [limit]: field("limit", n) });
    const base = { ...a(90), ...b(120) };
    const rule = code
      ? "source-constraint"
      : declared
        ? "checkout-limit"
        : "inferred-lte";
    if (declared)
      base[".mergeproof.json"] = {
        rules: [
          {
            id: rule,
            op: "lte",
            left: { file: charge, pointer: "/charge" },
            right: { file: limit, pointer: "/limit" },
          },
        ],
      };
    if (code)
      base["check." + ext] =
        ext === "py"
          ? "from cart import charge\nfrom provider import limit\nassert charge <= limit\n"
          : 'import {charge} from "./cart";import {limit} from "./provider";\n' +
            (family === "dynamic"
              ? "const value = () => charge; if(value()>limit) throw Error();"
              : "if(charge>limit) throw Error();") +
            "\n";
    // Negative challenge: the provider value limits rows per page. The cart
    // independently allows up to 120 cents. The names alone imply no contract.
    if (family === "unrelated")
      base["README.txt"] =
        "charge in cents <= 120. limit in rows per page <= 200.";
    const sides = [a(100 + delta), b(100)];
    f.branches(base, ...(reverse ? sides.reverse() : sides));
    const target = f.git("rev-parse", "main"),
      source = f.git("rev-parse", "feature");
    const ancestor = f.git("merge-base", target, source);
    f.git("merge", "--no-edit", "feature");
    const tree = f.git("write-tree");
    function fails(ref) {
      const number = (file) =>
        Number(f.git("show", ref + ":" + file).match(/\d+/)[0]);
      const cents = number(charge),
        maximum = number(limit);
      return family === "unrelated"
        ? cents > 120 || maximum > 200
        : maximum - cents < 0;
    }
    for (const parent of [ancestor, target, source])
      assert.equal(fails(parent), false);
    const expected = fails(tree);
    const r = audit(source, target, { cwd: f.cwd, deep: true, evidence: true });
    assert.equal(r.tree, tree);
    const hit = r.decision.signals.find((s) => s.rule === rule);
    const tier = declared ? "E3" : "E2";
    if (hit) assert.equal(hit.evidence, tier);
    return {
      family,
      delta,
      reverse,
      tree,
      rule,
      tier,
      expected,
      observed: !!hit,
      supported: family !== "dynamic",
      verdict: r.verdict,
      complete: r.decision.coverage.complete,
    };
  } finally {
    f.close();
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  for (const c of cases) console.log(JSON.stringify(mutate(c)));

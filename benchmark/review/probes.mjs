// Build the labels with Git and Node, independent of the audit implementation.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { join, basename } from "node:path";
import { writeFileSync, mkdirSync } from "node:fs";
import { repo } from "../fixtures.mjs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";

const f = repo();
const stats = {};
const failures = [];
function score(rule, file, expected, found) {
  const table = stats[rule] ??= { TP: 0, FP: 0, TN: 0, FN: 0 };
  table[(expected === found ? "T" : "F") + (found ? "P" : "N")]++;
  if (found !== expected) failures.push({ rule, file, expected, found });
}
try {
  const base = {}, source = {}, markers = [], packages = [];
  const { cwd } = f;
  for (const [i, value] of ["left", "base", "right"].entries())
    writeFileSync(join(cwd, String(i)), value + "\n");
  for (const width of [7, 9, 12]) {
    let content;
    try {
      execFileSync("git", ["merge-file", "-p", "--marker-size=" + width, "0", "1", "2"],
        { cwd, encoding: "utf8" });
      throw Error("expected Git conflict");
    } catch (e) {
      if (e.status !== 1) throw e;
      content = e.stdout;
    }
    for (const ext of ["js", "py", "ts", "go", "cs", "vue", "cpp", "JAVA"]) {
      const [a,,b,,c] = content.split("\n");
      const cases = [
        content, "\ufeff" + content, content.replaceAll("\n", "\r\n"),
        [a,c,b].join("\n"), [a,b].join("\n"), [a,b,c.slice(1)].join("\n"),
        [b,a,c].join("\n"), [a,"normal code",c].join("\n"),
      ];
      cases.forEach((text, i) => {
        const file = "markers/" + width + "-" + i + "." + ext;
        source[file] = text;
        markers.push([file, i < 3]);
      });
    }
  }
  // Exercise all permutations of Node require, node and default conditions.
  function resolveExport(name, spec) {
    const dir = join(cwd, "node_modules", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, exports: spec }));
    for (const key of ["require", "node", "default"])
      writeFileSync(join(dir, key + ".js"), "");
    const cjs = basename(createRequire(join(cwd, "entry.cjs")).resolve(name));
    const esm = execFileSync(process.execPath, ["--input-type=module", "-e",
      "console.log(import.meta.resolve(process.argv[1]))", name], { cwd, encoding: "utf8" });
    return cjs + "/" + basename(esm.trim());
  }
  const keys = ["require", "node", "default"];
  for (const a of keys) for (const b of keys.filter(x => x !== a)) {
    const order = [a, b, keys.find(x => x !== a && x !== b)];
    for (const nested of [false, true]) {
      const spec = list => {
        const map = Object.fromEntries(list.map(k => [k, "./" + k + ".js"]));
        return nested ? { ".": map } : map;
      };
      const name = "sample-" + packages.length;
      const file = name + "/package.json";
      const initial = a === "default" && b === "node" ? ["default", "require", "node"] : keys;
      base[file] = { exports: spec(initial) };
      source[file] = { exports: spec(order) };
      const before = resolveExport(name + "-before", spec(initial));
      const after = resolveExport(name + "-after", spec(order));
      packages.push([file, before !== after]);
    }
  }
  f.branches(base, {}, source);
  const r = audit("feature", "main", { cwd });
  for (const [rule, cases] of [["committed-conflict", markers], ["package-contract", packages]]) {
    for (const [file, expected] of cases) {
      const found = r.findings.some(x => x.file === file && x.rule === rule);
      score(rule, file, expected, found);
    }
  }
  console.log(JSON.stringify({ stats, failures }, null, 2));
  if (failures.length) process.exitCode = 1;
} finally {
  f.close();
}

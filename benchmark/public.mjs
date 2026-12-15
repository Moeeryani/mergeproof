import { execFileSync } from "node:child_process";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
const root = resolve(process.argv[2] || "node_modules/.cache/mergeproof");
mkdirSync(root, { recursive: true });
const pins = JSON.parse(
  readFileSync(new URL("./public-pins.json", import.meta.url)),
);
const rows = [];
const start = performance.now();
for (const { project, tip, merges, updates, heldOut = false } of pins) {
  const cwd = resolve(root, project.split("/")[1]);
  const git = (...args) =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: "pipe",
      maxBuffer: 8e6,
    }).trim();
  if (!existsSync(cwd))
    execFileSync(
      "git",
      [
        "clone",
        "--no-checkout",
        "--bare",
        "--no-tags",
        "--single-branch",
        "https://github.com/" + project + ".git",
        cwd,
      ],
      { stdio: "inherit" },
    );
  git("cat-file", "-e", tip + "^{commit}");
  // Independent oracle, based on the committed data and no MergeProof code.
  const cache = new Map();
  function observe(commit) {
    if (cache.has(commit)) return cache.get(commit);
    const load = (f) => {
      try {
        return JSON.parse(git("show", commit + ":" + f));
      } catch {
        return null;
      }
    };
    const states = {};
    if (project === "Shopify/dawn") {
      const schema = load("config/settings_schema.json");
      for (const [i, group] of (schema ?? []).entries()) {
        for (const [j, s] of (group.settings ?? []).entries()) {
          if (
            s.type === "range" &&
            ["min", "max", "default"].every((k) => Number.isFinite(s[k]))
          )
            states[i + "/" + j] = s.min <= s.default && s.default <= s.max;
        }
      }
    } else {
      for (const name of git("ls-tree", "-r", "--name-only", commit)
        .split("\n")
        .filter((f) => /(^|\/)package-lock\.json$/.test(f))) {
        const dir = name.slice(0, -"package-lock.json".length);
        const p = load(dir + "package.json"),
          lock = load(name);
        for (const k of [
          "name",
          "version",
          "dependencies",
          "devDependencies",
          "optionalDependencies",
          "peerDependencies",
        ]) {
          if (!p || !lock) continue;
          if (
            ["name", "version"].includes(k) &&
            p[k] !== undefined &&
            lock[k] !== undefined
          )
            states[dir + k] = p[k] === lock[k];
          const root = lock.packages?.[""];
          if (root && p[k] !== undefined && root[k] !== undefined)
            states[dir + "root/" + k] = isDeepStrictEqual(p[k], root[k]);
        }
      }
    }
    cache.set(commit, states);
    return states;
  }
  for (const sha of [...merges, ...updates]) {
    const actual = merges.includes(sha) ? sha : null;
    const [target, source = sha] = git("show", "-s", "--format=%P", sha).split(
      " ",
    );
    const row = { project, sha, heldOut, kind: actual ? "merge" : "update" };
    rows.push(row);
    try {
      const r = audit(source, target, { cwd, actual, deep: true });
      const [a, b, c] = [r.base, target, sha].map(observe);
      const fields = Object.keys(a).filter((k) => a[k] && b[k] && k in c);
      const broken = fields.filter((k) => !c[k]);
      const issues = r.discovery.suggestions.filter(
        (p) => p.status !== "consistent",
      );
      Object.assign(row, {
        verdict: r.verdict,
        conflicts: r.conflicts.length,
        resolutionPaths: r.resolutionDelta?.length ?? null,
        checked: fields.length,
        violations: broken,
        inferred: issues.map((i) => i.id),
        combined: issues.filter((i) => i.status === "combined-only").length,
        suggestions: r.discovery.suggestions.length,
        markers: r.findings
          .filter((x) => x.rule === "committed-conflict")
          .map((x) => x.file),
        otherFindings: r.findings.length - issues.length,
        gaps: r.gaps.length,
      });
      const scored = issues.filter((x) =>
        project === "Shopify/dawn"
          ? x.left.file === "config/settings_schema.json"
          : x.reason.startsWith("npm "),
      );
      row.scoredWarnings = scored.length;
      row.label = !fields.length
        ? "unscored"
        : broken.length
          ? scored.length
            ? "TP"
            : "FN"
          : scored.length
            ? "FP"
            : "TN";
    } catch (e) {
      row.error = e.message.split("\n")[0];
      row.label = "error";
    }
  }
  console.error(project, Math.round(performance.now() - start) + " ms");
}
const counts = Object.fromEntries(
  ["TP", "TN", "FP", "FN", "unscored", "error"].map((k) => [
    k,
    rows.filter((r) => r.label === k).length,
  ]),
);
console.log(JSON.stringify({ counts, rows }, null, 2));
if (counts.error) process.exitCode = 1;

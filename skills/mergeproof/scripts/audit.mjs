import { evaluate, validatePolicy } from "./evidence.mjs";
export { evaluate, compareEnvironments } from "./evidence.mjs";
import { removeTemp } from "./cleanup.mjs";
import { customChecks } from "./custom.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { snapshots } from "./objects.mjs";
import { discoverRules } from "./discover.mjs";
import { runtime } from "./runtime.mjs";
import { semantics } from "./semantic.mjs";
import { analyze } from "./rules.mjs";

const list = (text) => text.split("\0").filter(Boolean);
function gitRunner(cwd, env) {
  return (...args) =>
    execFileSync(
      "git",
      ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", ...args],
      {
        cwd,
        env,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
}
export function audit(
  source,
  target,
  {
    cwd = process.cwd(),
    deep = false,
    impact = false,
    evidence = false,
    policy,
    actual,
    checks = [],
    discover = false,
    counterexamples = false,
    check,
    repeat,
    runner,
    image,
  } = {},
) {
  if (typeof impact !== "boolean") throw Error("Expected a boolean for impact");
  if (impact) deep = true;
  if (typeof counterexamples !== "boolean")
    throw Error("Expected a boolean for counterexamples");
  if (counterexamples) discover = true;
  if (typeof evidence !== "boolean" || (!evidence && policy !== undefined))
    throw Error("Policy requires evidence mode");
  if (policy !== undefined) validatePolicy(policy);
  const finish = (r) => (evidence ? evaluate(r, policy) : r);
  const local = gitRunner(cwd, {
    ...process.env,
    GIT_OPTIONAL_LOCKS: "0",
    GIT_NO_LAZY_FETCH: "1",
  });
  const pin = (ref) =>
    local(
      "rev-parse",
      "--verify",
      "--end-of-options",
      ref + "^{commit}",
    ).trim();
  const a = pin(target),
    b = pin(source),
    recorded = actual ? pin(actual) : null;
  if (local("rev-parse", "--is-shallow-repository").trim() === "true")
    throw Error("Full history required. Fetch both branches first.");
  const objects = local(
    "rev-parse",
    "--path-format=absolute",
    "--git-path",
    "objects",
  ).trim();
  if (objects.includes(path.delimiter))
    throw Error("Unsupported object directory separator");
  const format = local("rev-parse", "--show-object-format").trim();
  const dirty =
    local("rev-parse", "--is-bare-repository").trim() !== "true" &&
    !!local("status", "--porcelain", "--ignore-submodules=all").trim();
  const temp = mkdtempSync(path.join(tmpdir(), "mergeproof-"));
  try {
    const env = { ...process.env };
    for (const key of Object.keys(env))
      if (key.startsWith("GIT_")) delete env[key];
    Object.assign(env, {
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_NO_LAZY_FETCH: "1",
      GIT_ALTERNATE_OBJECT_DIRECTORIES: objects,
    });
    const git = gitRunner(temp, env);
    git(
      "init",
      "--bare",
      "--quiet",
      "--template=",
      "--object-format=" + format,
    );
    const bases = git("merge-base", "--all", a, b).trim().split("\n").sort();
    if (!bases[0] || bases.length > 8)
      throw Error(
        "Expected one to eight merge bases. Review history manually.",
      );
    function compare(base) {
      const changes = (x, y) =>
        list(git("diff", "--name-only", "--no-renames", "-z", x, y, "--"));
      const left = changes(base, a),
        right = changes(base, b),
        set = new Set(left);
      const report = {
        version: "0.4.0-alpha.3",
        source: b,
        target: a,
        base,
        recorded,
        dirty,
        mode: deep ? "deep" : "standard",
        targetChanges: left,
        sourceChanges: right,
        overlap: right.filter((f) => set.has(f)),
        conflicts: [],
        tree: null,
        changes: [],
        findings: [],
        edges: [],
        gaps: [],
      };
      if (dirty)
        report.gaps.push(
          "Local edits excluded. Only committed trees are compared.",
        );
      try {
        report.tree = git(
          "merge-tree",
          "--write-tree",
          "--name-only",
          "-z",
          a,
          b,
        )
          .split("\0")[0]
          .trim();
      } catch (e) {
        if (e.status !== 1 || !e.stdout) throw e;
        report.conflicts = list(e.stdout.split("\0\0")[0]).slice(1);
        if (!report.conflicts.length)
          throw Error("Git could not construct the candidate");
      }
      if (recorded) {
        if (git("show", "-s", "--format=%P", recorded).trim() !== a + " " + b)
          throw Error("Actual merge parents must be TARGET then SOURCE");
        const tree = git("rev-parse", recorded + "^{tree}").trim();
        report.resolutionDelta = report.tree
          ? changes(report.tree, tree)
          : null;
        report.tree = tree;
      }
      if (report.tree) {
        report.changes = changes(a, report.tree);
        const store = snapshots(git, temp, env, report);
        if (counterexamples) report.properties = [];
        analyze(report, store.files, store.read);
        if (deep || discover)
          discoverRules(report, store, () =>
            git("rev-list", "--first-parent", "--max-count=9", base)
              .trim()
              .split("\n")
              .slice(1),
          );
        if (deep || discover) semantics(report, store, impact);
        customChecks(report, store, checks);
        if (check !== undefined)
          runtime(report, store, check, { repeat, runner, image });
        report.changes = report.changes.sort();
      }
      report.verdict = !report.tree
        ? "CONFLICT"
        : report.findings.some((f) => f.level === "break")
          ? "BLOCK"
          : report.gaps.length
            ? "INCOMPLETE"
            : "REVIEW";
      report.checks = readFileSync(
        new URL("../references/checks.tsv", import.meta.url),
        "utf8",
      )
        .trim()
        .split("\n")
        .map((line) => {
          const [id, title, action] = line.split("\t");
          return { id, title, action, status: "Unverified" };
        });
      return report;
    }
    // Git synthesizes its own virtual base for merge-tree. Keep each real
    // ancestor for evidence, even if merging those ancestors would conflict.
    const reports = bases.map(compare);
    if (reports.length === 1) return finish(reports[0]);
    const report = { ...reports[0], mergeBases: bases, baseReports: reports };
    const union = (key) => [...new Set(reports.flatMap((r) => r[key]))].sort();
    report.gaps = union("gaps");
    report.targetChanges = union("targetChanges");
    report.sourceChanges = union("sourceChanges");
    report.overlap = union("overlap");
    const grouped = new Map();
    for (const view of reports) {
      for (const item of view.findings) {
        const key = JSON.stringify(item);
        if (!grouped.has(key))
          grouped.set(key, { ...item, observedAgainst: [] });
        grouped.get(key).observedAgainst.push(view.base);
      }
    }
    report.findings = [...grouped.values()];
    report.verdict = ["CONFLICT", "BLOCK", "INCOMPLETE", "REVIEW"].find((v) =>
      reports.some((r) => r.verdict === v),
    );
    return finish(report);
  } finally {
    removeTemp(temp);
  }
}

export { scan, scanMany } from "./scan.mjs";
import { checklistFacts } from "./checklist.mjs";
import { evaluate, validatePolicy } from "./evidence.mjs";
export { evaluate, compareEnvironments } from "./evidence.mjs";
import { customChecks } from "./custom.mjs";
import { readFileSync } from "node:fs";
import { scanContext } from "./scan-cache.mjs";
import { snapshots } from "./objects.mjs";
import { discoverRules } from "./discover.mjs";
import { runtime } from "./runtime.mjs";
import { semantics } from "./semantic.mjs";
import { analyze } from "./rules.mjs";

import { withRepository } from "./git-session.mjs";
import { repairPlan } from "./repair.mjs";
import { plan, monitor } from "./parallel.mjs";

const list = (text) => text.split("\0").filter(Boolean);

export const repair = (source, target, options) =>
  repairPlan(source, target, options, inspect);
export const matrix = (refs, options) => plan("matrix", refs, options, inspect);
export const stack = (refs, options) => plan("stack", refs, options, inspect);
export const worktrees = (options) => plan("worktrees", [], options, inspect);
export const watch = (options) => monitor(options, worktrees);

export function audit(source, target, options = {}) {
  const {
    impact = false,
    counterexamples = false,
    evidence = false,
    policy,
  } = options;
  if (typeof impact !== "boolean") throw Error("Expected a boolean for impact");
  if (typeof counterexamples !== "boolean")
    throw Error("Expected a boolean for counterexamples");
  if (typeof evidence !== "boolean" || (!evidence && policy !== undefined))
    throw Error("Policy requires evidence mode");
  if (policy !== undefined) validatePolicy(policy);
  return withRepository(options.cwd ?? process.cwd(), (session) => {
    const { local, pin } = session;
    const a = pin(target),
      b = pin(source);
    const recorded = options.actual ? pin(options.actual) : null;
    const dirty =
      !session.bare &&
      !!local("status", "--porcelain", "--ignore-submodules=all").trim();
    return inspect(session, b, a, options, { recorded, dirty });
  });
}

function inspect(
  { git, temp, env },
  b,
  a,
  {
    [scanContext]: context,
    postgresReplay,
    guardEvidence,
    deep = false,
    impact = false,
    evidence = false,
    policy,
    checks = [],
    discover = false,
    counterexamples = false,
    check,
    repeat,
    runner,
    image,
  } = {},
  { recorded = null, dirty = false, policyRef = a } = {},
) {
  if (impact) deep = true;
  if (counterexamples) discover = true;
  const finish = (r) => (evidence ? evaluate(r, policy) : r);
  const bases = git("merge-base", "--all", a, b).trim().split("\n").sort();
  if (!bases[0] || bases.length > 8)
    throw Error("Expected one to eight merge bases. Review history manually.");
  function compare(base) {
    const changes = (x, y) =>
      list(git("diff", "--name-only", "--no-renames", "-z", x, y, "--"));
    const left = changes(base, a),
      right = changes(base, b),
      set = new Set(left);
    const report = {
      version: "0.4.0-rc.8",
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
      report.tree = git("merge-tree", "--write-tree", "--name-only", "-z", a, b)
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
      report.resolutionDelta = report.tree ? changes(report.tree, tree) : null;
      report.tree = tree;
    }
    let observations;
    if (report.tree) {
      report.changes = changes(a, report.tree);
      const store = snapshots(
        git,
        temp,
        env,
        report,
        context?.limits.blobBytes,
        new Map(),
        deep && !context,
      );
      if (guardEvidence !== undefined) store.guardEvidence = guardEvidence;
      if (postgresReplay !== undefined) store.postgresReplay = postgresReplay;
      if (counterexamples) report.properties = [];
      analyze(report, store.files, store.read, policyRef);
      if (deep || discover)
        discoverRules(report, store, () =>
          git("rev-list", "--first-parent", "--max-count=9", base)
            .trim()
            .split("\n")
            .slice(1),
        );
      if (deep || discover) semantics(report, store, impact, context);
      customChecks(report, store, checks);
      if (check !== undefined)
        runtime(report, store, check, { repeat, runner, image });
      report.changes = report.changes.sort();
      if (impact) observations = checklistFacts(report, store);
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
        return {
          id,
          title,
          action,
          status: "Unverified",
          ...(observations?.has(id) && { evidence: observations.get(id) }),
        };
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
      if (!grouped.has(key)) grouped.set(key, { ...item, observedAgainst: [] });
      grouped.get(key).observedAgainst.push(view.base);
    }
  }
  report.findings = [...grouped.values()];
  report.verdict = ["CONFLICT", "BLOCK", "INCOMPLETE", "REVIEW"].find((v) =>
    reports.some((r) => r.verdict === v),
  );
  return finish(report);
}

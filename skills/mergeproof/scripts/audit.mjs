import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { analyze } from "./rules.mjs";

const list = (text) => text.split("\0").filter(Boolean);
function runner(cwd, env) {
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
  { cwd = process.cwd(), deep = false, actual } = {},
) {
  const local = runner(cwd, {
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
  const dirty = !!local(
    "status",
    "--porcelain",
    "--ignore-submodules=all",
  ).trim();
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
    const git = runner(temp, env);
    git(
      "init",
      "--bare",
      "--quiet",
      "--template=",
      "--object-format=" + format,
    );
    const base = git("merge-base", "--all", a, b).trim();
    if (!base || base.includes("\n"))
      throw Error("Expected one merge base. Review history manually.");
    const changes = (x, y) =>
      list(git("diff", "--name-only", "--no-renames", "-z", x, y, "--"));
    const left = changes(base, a),
      right = changes(base, b),
      set = new Set(left);
    const report = {
      version: "0.1.0",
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
    if (report.tree) {
      report.changes = changes(a, report.tree);
      const cache = new Map(),
        trees = new Map();
      const files = (ref) => {
        if (!trees.has(ref))
          trees.set(
            ref,
            new Set(list(git("ls-tree", "-r", "--name-only", "-z", ref))),
          );
        return trees.get(ref);
      };
      let bytes = 0;
      const read = (ref, file) => {
        if (!files(ref).has(file)) return undefined;
        const key = ref + ":" + file;
        if (!cache.has(key)) {
          const size = Number(git("cat-file", "-s", key));
          if (!Number.isFinite(size) || size > 2e6 || (bytes += size) > 32e6)
            throw Error("Inspection budget exceeded at " + file);
          cache.set(key, git("cat-file", "blob", key));
        }
        return cache.get(key);
      };
      analyze(report, files, read);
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
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

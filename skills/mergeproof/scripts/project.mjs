import { pythonCommand } from "./python.mjs";
import { spawnSync } from "node:child_process";
import { posix as path } from "node:path";
export function project(cwd = process.cwd()) {
  const run = (cmd, args) => {
    const p = spawnSync(cmd, args, {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
      maxBuffer: 32e6,
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_OPTIONAL_LOCKS: "0" },
    });
    return p.status === 0 ? p.stdout.trim() : "";
  };
  const git = (...args) => run("git", args);
  const branch = git("symbolic-ref", "--short", "HEAD");
  const refs = git(
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads",
    "refs/remotes",
  ).split("\n");
  const upstream = git("symbolic-ref", "--short", "refs/remotes/origin/HEAD");
  const target = [
    upstream,
    "origin/main",
    "origin/master",
    "main",
    "master",
    "trunk",
  ].find((x) => x && refs.includes(x));
  const files = git("ls-tree", "-r", "-z", "--name-only", "HEAD")
    .split("\0")
    .filter(Boolean);
  const names = files.map((f) => path.basename(f)),
    has = (n) => names.includes(n);
  const counts = {};
  for (const f of files) {
    const ext = path.extname(f);
    const lang = {
      ".js": "JavaScript",
      ".jsx": "JavaScript",
      ".mjs": "JavaScript",
      ".ts": "TypeScript",
      ".tsx": "TypeScript",
      ".py": "Python",
      ".php": "PHP",
      ".go": "Go",
      ".sql": "SQL",
      ".java": "Java",
      ".rs": "Rust",
    }[ext];
    if (lang) counts[lang] = (counts[lang] ?? 0) + 1;
  }
  const packages = files.filter((x) => /(^|\/)package.json$/.test(x));
  const libs = new Set();
  for (const f of packages.slice(0, 30)) {
    try {
      const m = JSON.parse(git("show", "HEAD:" + f));
      for (const k of Object.keys({ ...m.dependencies, ...m.devDependencies }))
        libs.add(k);
    } catch {}
  }
  const frameworks = [
    "react",
    "next",
    "express",
    "@nestjs/core",
    "vue",
    "jest",
    "vitest",
    "mocha",
    "@playwright/test",
  ].filter((x) => libs.has(x));
  if (has("manage.py")) frameworks.push("Django");
  if (has("artisan")) frameworks.push("Laravel");
  if (has("pytest.ini") || has("conftest.py")) frameworks.push("pytest");
  return {
    node: process.version,
    git: git("--version"),
    python: run(pythonCommand(), ["--version"]) || null,
    docker: run("docker", ["--version"]) || null,
    branch: branch || null,
    target: target ?? null,
    head: git("rev-parse", "--verify", "HEAD") || null,
    base: target ? git("merge-base", target, "HEAD") || null : null,
    shallow: git("rev-parse", "--is-shallow-repository") === "true",
    files: files.length,
    languages: counts,
    manifests: packages.length,
    frameworks,
    packageManagers: [
      "package-lock.json",
      "yarn.lock",
      "pnpm-lock.yaml",
      "bun.lock",
      "poetry.lock",
      "uv.lock",
      "composer.lock",
      "go.mod",
    ].filter(has),
    tests: files.filter((f) =>
      /(?:\btest_|\.(spec|test)\.|Test\.php$|_test.go$)/.test(f),
    ).length,
  };
}
export function defaultRefs(args) {
  if (args.length === 2) return args;
  if (args.length > 2) throw Error("Expected SOURCE TARGET");
  const p = project();
  if (!p.head)
    throw Error("Run in a Git project with commits, or try mergeproof demo");
  if (!p.target || !p.base)
    throw Error("Cannot infer an integration branch. Supply SOURCE TARGET.");
  if (!args.length && (!p.branch || p.target === p.branch || p.head === p.base))
    throw Error(
      "No incoming branch changes detected. Supply SOURCE TARGET or try mergeproof demo.",
    );
  return [args[0] ?? "HEAD", p.target];
}

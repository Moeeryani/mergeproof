import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const root = process.argv[2];
const pins = process.argv[3]
  ? JSON.parse(readFileSync(process.argv[3]))
  : readdirSync(root).map((name) => ({
      project: name.replace("--", "/"),
      ref: "HEAD",
    }));
const rows = [];
for (const { project, ref } of pins) {
  const cwd = join(root, project.replace("/", "--"));
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 64e6,
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
    }).trim();
  const hash = git("rev-parse", ref);
  const paths = git("ls-tree", "-rz", "--name-only", hash)
    .split("\0")
    .filter(Boolean);
  const changes = git(
    "diff",
    "--no-ext-diff",
    "--no-renames",
    "--name-only",
    "-z",
    hash + "^",
    hash,
  )
    .split("\0")
    .filter(Boolean);
  rows.push({
    project,
    ref: hash,
    paths: paths.length,
    changed: changes.length,
    caseAliases: paths.length - new Set(paths.map((f) => f.toLowerCase())).size,
  });
}
console.log(JSON.stringify(rows, null, 2));

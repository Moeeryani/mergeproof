// Worktree contents are never staged in the user's index. Run status against
// a disposable copy with repository hooks and configured filters unavailable.
import {
  copyFileSync,
  lstatSync,
  readFileSync,
  realpathSync,
  utimesSync,
} from "node:fs";
import { join, isAbsolute } from "node:path";
import { runner } from "./git-session.mjs";

const paths = (value) => value.split("\0").filter(Boolean);
export const snapshotLimits = {
  worktrees: 16,
  paths: 300,
  fileBytes: 4000000,
  treeBytes: 16000000,
};
function regular(root, file) {
  const parts = file.split("/");
  let path = root;
  for (const [i, part] of parts.entries()) {
    if (
      !part ||
      part === "." ||
      part === ".." ||
      part.toLowerCase() === ".git" ||
      part.includes("\ufffd") ||
      (process.platform === "win32" && /[\\:]/.test(part))
    )
      throw Error("Unsupported path");
    path = join(path, part);
    const stat = lstatSync(path);
    if (i === parts.length - 1) {
      if (!stat.isFile()) throw Error("Only regular file edits are supported");
      return { path, stat };
    }
    if (!stat.isDirectory()) throw Error("Unsupported parent directory");
  }
}
function capture(session, entry, includeUntracked) {
  const { git, temp, env, commit } = session;
  // Honor the user's global excludes without inheriting another checkout's Git paths.
  const config = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) =>
        !k.startsWith("GIT_") ||
        k === "GIT_CONFIG_GLOBAL" ||
        k === "GIT_CONFIG_NOSYSTEM",
    ),
  );
  const local = runner(entry.path, {
    ...config,
    GIT_OPTIONAL_LOCKS: "0",
    GIT_NO_LAZY_FETCH: "1",
  });
  const common = (cmd) =>
    realpathSync(
      cmd("rev-parse", "--path-format=absolute", "--git-common-dir").trimEnd(),
    );
  if (
    common(local) !== common(session.local) ||
    realpathSync(local("rev-parse", "--show-toplevel").trimEnd()) !==
      realpathSync(entry.path)
  )
    throw Error("Worktree registration mismatch");
  if (local("rev-parse", "HEAD").trim() !== entry.head)
    throw Error("HEAD moved");
  const index = join(temp, "worktree-index");
  const original = local(
    "rev-parse",
    "--path-format=absolute",
    "--git-path",
    "index",
  ).trimEnd();
  if (local("rev-parse", "--shared-index-path").trim())
    throw Error("Split index");
  if (
    paths(local("ls-files", "-v", "-z")).some((line) => /^[a-zS] /.test(line))
  )
    throw Error("Sparse or assumed-unchanged entries");
  const indexed = paths(local("ls-files", "--stage", "-z"));
  if (indexed.some((row) => row.startsWith("160000 ")))
    entry.gaps.push("Submodule worktrees excluded.");
  // A fresh copy timestamp can hide same-tick, same-size edits from Git's
  // racy-index check. Round down so it rechecks ambiguous entries.
  const stamp = Math.floor(lstatSync(original).mtimeMs / 1000);
  copyFileSync(original, index);
  utimesSync(index, stamp, stamp);
  git("update-ref", "--no-deref", "HEAD", entry.head);
  const view = runner(entry.path, {
    ...env,
    GIT_DIR: temp,
    GIT_WORK_TREE: entry.path,
    GIT_INDEX_FILE: index,
    GIT_OPTIONAL_LOCKS: "0",
  });
  const status = paths(
    view(
      "-c",
      "core.bare=false",
      "status",
      "--porcelain=v1",
      "-z",
      "--no-renames",
      "--untracked-files=no",
      "--ignore-submodules=dirty",
    ),
  );
  const changed = new Map();
  for (const row of status) {
    const xy = row.slice(0, 2),
      file = row.slice(3);
    if (xy.includes("U") || ["DD", "AA"].includes(xy))
      throw Error("Unresolved index");
    if (xy[0] !== " ") entry.staged.push(file);
    if (xy[1] !== " ") entry.unstaged.push(file);
    changed.set(file, xy.includes("D"));
  }
  const untracked = paths(
    local("ls-files", "--others", "--exclude-standard", "-z"),
  );
  entry.untracked = untracked.slice(0, snapshotLimits.paths);
  entry.untrackedCount = untracked.length;
  if (untracked.length && !includeUntracked)
    entry.gaps.push(
      "Untracked contents excluded. Use --include-untracked to inspect them.",
    );
  if (includeUntracked) for (const file of untracked) changed.set(file, false);
  if (changed.size > snapshotLimits.paths) throw Error("Snapshot path limit");
  if (!changed.size) return entry.head;
  let bytes = 0;
  const rows = [];
  for (const [file, deleted] of changed) {
    if (file.includes("\ufffd")) throw Error("Unsupported filename encoding");
    if (deleted) {
      rows.push("0 " + "0".repeat(entry.head.length) + "\t" + file + "\0");
      continue;
    }
    const { stat, path } = regular(entry.path, file);
    bytes += stat.size;
    if (
      stat.size > snapshotLimits.fileBytes ||
      bytes > snapshotLimits.treeBytes
    )
      throw Error("Snapshot byte limit");
    const data = readFileSync(path);
    const after = lstatSync(path);
    if (
      data.length !== stat.size ||
      stat.mtimeMs !== after.mtimeMs ||
      stat.ino !== after.ino
    )
      throw Error("File moved during snapshot");
    const blob = git
      .input(data, "hash-object", "-w", "--stdin", "--no-filters")
      .trim();
    const mode =
      process.platform === "win32"
        ? indexed
            .find((row) => row.slice(row.indexOf("\t") + 1) === file)
            ?.startsWith("100755 ")
          ? "100755"
          : "100644"
        : stat.mode & 0o111
          ? "100755"
          : "100644";
    rows.push(mode + " " + blob + "\t" + file + "\0");
  }
  git("read-tree", entry.head);
  git.input(rows.join(""), "update-index", "-z", "--index-info");
  const tree = git("write-tree").trim();
  return tree === git("rev-parse", entry.head + "^{tree}").trim()
    ? entry.head
    : commit(tree, entry.head);
}

export function inventory(session, includeUntracked) {
  const raw = session.local("worktree", "list", "--porcelain", "-z");
  const records = raw.split("\0\0").filter(Boolean);
  const entries = [];
  for (const record of records.slice(0, snapshotLimits.worktrees)) {
    const fields = new Map(
      paths(record).map((line) => {
        const i = line.indexOf(" ");
        return i < 0 ? [line, true] : [line.slice(0, i), line.slice(i + 1)];
      }),
    );
    const entry = {
      path: fields.get("worktree"),
      head: fields.get("HEAD"),
      branch: fields.get("branch")?.replace(/^refs\/heads\//, "") ?? null,
      detached: fields.has("detached"),
      locked: fields.has("locked"),
      bare: fields.has("bare"),
      staged: [],
      unstaged: [],
      untracked: [],
      gaps: [],
    };
    entries.push(entry);
    if (entry.bare) continue;
    try {
      if (
        !entry.path ||
        entry.path.includes("\ufffd") ||
        !isAbsolute(entry.path) ||
        fields.has("prunable")
      )
        throw Error("Unavailable worktree");
      entry.snapshot = capture(session, entry, includeUntracked);
    } catch (e) {
      // Git diagnostics can contain arbitrary filenames and content.
      const reason =
        e.code || e.status !== undefined
          ? "Unavailable worktree or index"
          : e.message;
      entry.gaps.push(reason);
    }
  }
  return { entries, omitted: records.length - entries.length };
}

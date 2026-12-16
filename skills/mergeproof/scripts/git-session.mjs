import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { removeTemp } from "./cleanup.mjs";

export function runner(cwd, env) {
  const exec = (input, args) =>
    execFileSync(
      "git",
      ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", ...args],
      {
        cwd,
        env,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        input,
        stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      },
    );
  const git = (...args) => exec(undefined, args);
  git.input = (input, ...args) => exec(input, args);
  return git;
}

export const localEnv = () => ({
  ...process.env,
  GIT_OPTIONAL_LOCKS: "0",
  GIT_NO_LAZY_FETCH: "1",
});

// All new objects, indexes and merge commits live here. The caller's object
// directory is only an alternate. No branch is checked out or advanced.
export function withRepository(cwd, run) {
  const local = runner(cwd, localEnv());
  const pin = (ref) => {
    if (typeof ref !== "string" || !ref || ref.includes("\0"))
      throw Error("Expected a Git revision");
    return local(
      "rev-parse",
      "--verify",
      "--end-of-options",
      ref + "^{commit}",
    ).trim();
  };
  if (local("rev-parse", "--is-shallow-repository").trim() === "true")
    throw Error("Full history required. Fetch both branches first.");
  const objects = local(
    "rev-parse",
    "--path-format=absolute",
    "--git-path",
    "objects",
  ).trimEnd();
  if (objects.includes(path.delimiter))
    throw Error("Unsupported object directory separator");
  const format = local("rev-parse", "--show-object-format").trim();
  const temp = mkdtempSync(path.join(tmpdir(), "mergeproof-"));
  try {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
    );
    Object.assign(env, {
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_NO_LAZY_FETCH: "1",
      GIT_ALTERNATE_OBJECT_DIRECTORIES: objects,
      GIT_AUTHOR_NAME: "MergeProof",
      GIT_COMMITTER_NAME: "MergeProof",
      GIT_AUTHOR_EMAIL: "simulation@example.invalid",
      GIT_COMMITTER_EMAIL: "simulation@example.invalid",
      GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
      GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
    });
    const git = runner(temp, env);
    git(
      "init",
      "--bare",
      "--quiet",
      "--template=",
      "--object-format=" + format,
    );
    const commit = (tree, ...parents) =>
      git(
        "commit-tree",
        tree,
        ...parents.flatMap((oid) => ["-p", oid]),
        "-m",
        "MergeProof simulation",
      ).trim();
    return run({ local, pin, env, temp, git, commit });
  } finally {
    removeTemp(temp);
  }
}

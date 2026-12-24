import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { removeTemp } from "./cleanup.mjs";

// The standard Windows cmd shim starts a second process for every Git call.
// Only bypass that exact shim, never a portable install or a redirected path.
export function gitBinary(env, platform = process.platform, resolve = realpathSync.native) {
  if (platform !== "win32") return "git";
  const root = env.ProgramFiles;
  const search = env.PATH ?? env.Path;
  if (!root || !search || !/^[a-z]:[\\/]Program Files$/i.test(root)) return "git";
  const win = path.win32;
  const wrapper = win.join(root, "Git", "cmd", "git.exe");
  const direct = win.join(root, "Git", "mingw64", "bin", "git.exe");
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  for (const entry of search.split(";")) {
    const dir = entry.replace(/^"([^"]+)"$/, "$1");
    if (!/^[a-z]:[\\/]/i.test(dir)) return "git";
    const file = win.join(dir, "git.exe");
    let actual;
    try {
      actual = resolve(file);
    } catch (error) {
      if (error.code === "ENOENT") continue;
      return "git";
    }
    if (!same(file, wrapper) || !same(actual, wrapper)) return "git";
    try {
      return same(resolve(direct), direct) ? direct : "git";
    } catch {
      return "git";
    }
  }
  return "git";
}

export function runner(cwd, env) {
  const binary = gitBinary(env);
  const exec = (input, args) =>
    execFileSync(
      binary,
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
  git.binary = binary;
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
  // Keep the path last so an embedded newline is never parsed as another flag.
  const [shallow, isBare, format, ...location] = local(
    "rev-parse", "--is-shallow-repository", "--is-bare-repository",
    "--show-object-format", "--path-format=absolute", "--git-path", "objects",
  ).replace(/\n$/, "").split("\n");
  if (shallow === "true")
    throw Error("Full history required. Fetch both branches first.");
  const objects = location.join("\n");
  if (shallow !== "false" || !["true", "false"].includes(isBare) ||
      !["sha1", "sha256"].includes(format) || !path.isAbsolute(objects))
    throw Error("Unexpected Git repository metadata");
  if (objects.includes(path.delimiter))
    throw Error("Unsupported object directory separator");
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
    return run({ local, pin, env, temp, git, commit, bare: isBare === "true" });
  } finally {
    removeTemp(temp);
  }
}

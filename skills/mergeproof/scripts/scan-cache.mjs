import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, relative, isAbsolute, dirname, sep } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { pythonCommand } from "./python.mjs";

export const scanContext = Symbol("scan");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const inside = (root, dir) => {
  const rel = relative(root, dir);
  return rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
};

function validateDirectory(dir, local) {
  const stat = lstatSync(dir, { throwIfNoEntry: false });
  if (
    stat &&
    (!stat.isDirectory() ||
      (process.platform !== "win32" &&
        (stat.uid !== process.getuid() || stat.mode & 0o077)))
  )
    throw Error("Use a private cache directory (owner only)");
  const path = stat
    ? realpathSync(dir)
    : join(realpathSync(dirname(dir)), relative(dirname(dir), dir));
  const roots = local("worktree", "list", "--porcelain", "-z")
    .split("\0")
    .filter((v) => v.startsWith("worktree "))
    .map((v) => v.slice(9));
  roots.push(
    local("rev-parse", "--path-format=absolute", "--git-common-dir").trimEnd(),
  );
  if (roots.some((root) => inside(root, path)))
    throw Error("Keep the cache outside the repository and its worktrees");
}

// Cache only parser results and lexical imports. Re-evaluate policies, paths,
// revisions, links, suppression and findings on every invocation.
export function createIndex(options, local) {
  const { cacheDir, cacheBytes } = options;
  const stats = {
    state: cacheDir ? "cold" : "disabled",
    modelHits: 0,
    modelMisses: 0,
    shared: 0,
    indexHits: 0,
    indexMisses: 0,
    graphHits: 0,
    graphMisses: 0,
    notStored: 0,
    bytes: 0,
  };
  let prior = new Map();
  const entries = new Map();
  let used = 0;
  const version = "mergeproof-0.4.0-rc.8-2:" + process.versions.node;
  if (cacheDir) {
    validateDirectory(cacheDir, local);
    const file = join(cacheDir, "mergeproof-v1.json");
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (stat) {
      if (!stat.isFile() || stat.nlink !== 1)
        throw Error("Expected a regular private cache file");
      try {
        if (stat.size > cacheBytes) throw Error();
        const bytes = readFileSync(file);
        if (digest(bytes.subarray(65)) !== bytes.subarray(0, 64).toString())
          throw Error();
        const data = JSON.parse(bytes.subarray(65));
        if (data.version !== version) throw Error();
        prior = new Map(data.records);
        stats.state = "warm";
      } catch {
        stats.state = "rebuilt";
      }
    }
  }
  let python;
  function modelKey(id, file) {
    if (!cacheDir) return null;
    if (file.endsWith(".py")) {
      if (python === undefined) {
        const probe = spawnSync(pythonCommand(), ["-I", "-S", "--version"], {
          encoding: "utf8",
          timeout: 3000,
        });
        python = probe.status === 0 ? probe.stdout.trim() : null;
      }
      if (!python) return null;
      return "model:scope4:" + python + ":" + id;
    }
    return "model:scope4:babel:" + id;
  }
  function remember(key, value) {
    if (!key || entries.has(key) || !cacheDir) return;
    // JSON cannot represent non-finite literals. Reparse those rather
    // than turning an overflowing number into null on a later scan.
    if (
      key.startsWith("model:") &&
      Object.values(value.values ?? {}).some(
        (n) => typeof n === "number" && !Number.isFinite(n),
      )
    ) {
      stats.notStored++;
      return;
    }
    const length = Buffer.byteLength(JSON.stringify([key, value])) + 1;
    if (used + length + 256 > cacheBytes) {
      stats.notStored++;
      return;
    }
    used += length;
    entries.set(key, value);
  }
  function get(kind, key) {
    const item = key ? (entries.get(key) ?? prior.get(key)) : undefined;
    stats[kind + (item === undefined ? "Misses" : "Hits")]++;
    if (item !== undefined) remember(key, item);
    return item;
  }
  function retain(key) {
    if (key && prior.has(key)) remember(key, prior.get(key));
  }
  function save() {
    if (!cacheDir) return;
    if (
      stats.state === "warm" &&
      entries.size === prior.size &&
      [...entries].every(([k, v]) => prior.get(k) === v)
    ) {
      stats.unchanged = true;
      stats.bytes = lstatSync(join(cacheDir, "mergeproof-v1.json")).size;
      return;
    }
    const json = JSON.stringify({ version, records: [...entries] });
    const bytes = digest(json) + "\n" + json;
    stats.bytes = Buffer.byteLength(bytes);
    writeFileSync(join(tmpdir(), "next-index"), bytes, {
      flag: "wx",
      mode: 0o600,
    });
  }
  return { stats, modelKey, get, remember, retain, save };
}

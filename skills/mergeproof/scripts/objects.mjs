import { execFileSync } from "node:child_process";

// Deduplicate by object ID across all four snapshots. Keep binary data intact.
export function snapshots(git, cwd, env, r) {
  const trees = new Map(),
    cache = new Map();
  let bytes = 0;
  function tree(ref) {
    if (!trees.has(ref)) {
      const rows = new Map();
      for (const row of git("ls-tree", "-r", "-z", ref).split("\0")) {
        if (!row) continue;
        const i = row.indexOf("\t"),
          [mode, type, id] = row.slice(0, i).split(" ");
        rows.set(row.slice(i + 1), { mode, type, id });
      }
      trees.set(ref, rows);
    }
    return trees.get(ref);
  }
  const filesCache = new Map();
  function files(ref) {
    if (!filesCache.has(ref)) filesCache.set(ref, new Set(tree(ref).keys()));
    return filesCache.get(ref);
  }
  function batch(args, input) {
    return execFileSync("git", ["cat-file", ...args], {
      cwd,
      env,
      input,
      maxBuffer: 36e6,
      stdio: ["pipe", "pipe", "pipe"],
    });
  }
  function preload(ref, paths) {
    const ids = [
      ...new Set(
        paths
          .map((f) => tree(ref).get(f)?.id)
          .filter((id) => id && !cache.has(id)),
      ),
    ];
    if (!ids.length) return;
    const info = batch(["--batch-check"], ids.join("\n") + "\n")
      .toString()
      .trim()
      .split("\n");
    const selected = [];
    for (const row of info) {
      const [id, type, n] = row.split(" ");
      if (type !== "blob" || !(+n <= 2e6) || bytes + +n > 32e6) {
        cache.set(id, null);
        continue;
      }
      bytes += +n;
      selected.push(id);
    }
    if (!selected.length) return;
    const data = batch(["--batch"], selected.join("\n") + "\n");
    let pos = 0;
    for (const id of selected) {
      const end = data.indexOf(10, pos);
      const [oid, type, n] = data.toString("utf8", pos, end).split(" ");
      if (oid !== id || type !== "blob" || !(+n >= 0))
        throw Error("Invalid object batch");
      pos = end + 1;
      cache.set(id, data.subarray(pos, pos + +n));
      pos += +n + 1;
    }
  }
  function blob(ref, f) {
    const entry = tree(ref).get(f);
    if (!entry) return;
    if (!cache.has(entry.id)) preload(ref, [f]);
    const value = cache.get(entry.id);
    if (!value || !entry.mode.startsWith("100"))
      throw Error("Unsupported object or inspection limit at " + f);
    return value;
  }
  function read(ref, f) {
    return blob(ref, f)?.toString("utf8");
  }
  read.preload = preload;
  read.optional = (ref, f) => {
    try {
      return read(ref, f);
    } catch (e) {
      if (!r.gaps.includes(e.message) && r.gaps.length < 100)
        r.gaps.push(e.message);
    }
  };
  return { files, read, blob, tree, preload };
}

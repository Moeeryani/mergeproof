import { posix as path } from "node:path";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// Deduplicate by object ID across all four snapshots. Keep binary data intact.
export function snapshots(
  git,
  cwd,
  env,
  r,
  maxBytes = 32e6,
  trees = new Map(),
) {
  const cache = new Map();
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
      if (type !== "blob" || !(+n <= 4e6) || bytes + +n > maxBytes) {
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
    // Follow only relative Git blob links, without filesystem resolution.
    const original = f;
    const visited = new Set();
    while (tree(ref).get(f)?.mode === "120000") {
      if (visited.has(f) || visited.size >= 12)
        throw Error("Circular or deep Git link at " + original);
      visited.add(f);
      preload(ref, [f]);
      const link = cache.get(tree(ref).get(f).id)?.toString("utf8");
      if (!link || path.isAbsolute(link))
        throw Error("Unsupported Git link at " + original);
      f = path.join(path.dirname(f), link);
      if (f.startsWith("../") || !tree(ref).has(f))
        throw Error("Unresolved Git link at " + original);
    }
    return blob(ref, f)?.toString("utf8");
  }
  // Search the candidate tree in Git before materializing potentially large
  // dependency graphs. Only importers of changed paths can introduce edges.
  read.importers = (ref, changes, scripts, mode = "legacy") => {
    const needles = new Set();
    for (const file of changes) {
      if (mode === "python") {
        if (!file.endsWith(".py")) continue;
        const stem = path.basename(file, ".py");
        if (!stem || stem.includes("\n")) return scripts;
        const name =
          stem === "__init__" ? path.basename(path.dirname(file)) : stem;
        for (const prefix of ["from ", "from .", ".", "import "])
          needles.add(prefix + name);
        continue;
      }
      if (mode === "javascript" && file.endsWith(".py")) continue;
      const removed = !tree(ref).has(file);
      if (mode === "legacy" && !removed && !/\.[cm]?tsx?$/.test(file)) continue;
      const parts = file.split("/");
      const stem = parts.pop().replace(/\.[cm]?[jt]sx?$/, "");
      if (!stem || stem.includes("\n")) return scripts;
      // A bare filename in a file read can contradict a declared route.
      // Only use this conservative search to retain a comparison.
      needles.add(mode === "configuration" ? stem : "/" + stem);
      if (stem === "index") needles.add("/" + (parts.pop() ?? ""));
    }
    const selected = new Set(scripts.filter((f) => changes.has(f)));
    if (needles.size) {
      writeFileSync(cwd + "/patterns", [...needles].join("\n"));
      try {
        const rows = git(
          "grep",
          "--threads=4",
          ...(mode === "configuration" ? ["-i"] : []),
          "--no-textconv",
          "-l",
          "-z",
          "-F",
          "-f",
          cwd + "/patterns",
          ref,
          "--",
          ...(mode === "configuration"
            ? [":(icase)*.py", ":(icase)*.php", ":(icase)*.js", ":(icase)*.ts",
               ":(icase)*.?js", ":(icase)*.?ts", ":(icase)*.jsx", ":(icase)*.tsx",
               ":(icase)*.?jsx", ":(icase)*.?tsx"]
            : mode === "python"
            ? ["*.py"]
            : [
                "*.ts",
                "*.tsx",
                "*.js",
                "*.jsx",
                "*.mjs",
                "*.cjs",
                "*.cts",
                "*.mts",
                "*.ctsx",
                "*.mtsx",
                "*.mjsx",
                "*.cjsx",
              ]),
        );
        for (const row of rows.split("\0"))
          if (row) selected.add(row.slice(ref.length + 1));
      } catch (e) {
        if (e.status !== 1) return scripts;
      }
    }
    return [...selected];
  };
  read.preload = preload;
  read.optional = (ref, f) => {
    try {
      return read(ref, f);
    } catch (e) {
      if (!r.gaps.includes(e.message) && r.gaps.length < 100)
        r.gaps.push(e.message);
    }
  };
  return {
    files,
    read,
    blob,
    tree,
    preload,
    priorityStore: (budget) => snapshots(git, cwd, env, r, budget, trees),
  };
}

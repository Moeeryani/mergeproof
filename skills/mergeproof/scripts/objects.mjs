import { gap as recordGap } from "./coverage.mjs";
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
  expanded = false,
  stats = null,
) {
  const cache = new Map();
  const failures = new Map();
  const reasons = new Map();
  let bytes = 0;
  // Page metadata contains IDs only. A batch buffer can be released as a
  // whole, even though its individual entries are Buffer.subarray views.
  const pages = new Map();
  const resident = new Set();
  const sizes = new Map();
  const large = new Set();
  if (expanded && !stats) {
    stats = { peakBytes: 0, evictions: 0, batches: 0, largeJson: 0 };
  }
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
    return execFileSync(git.binary ?? "git", ["cat-file", ...args], {
      cwd,
      env,
      input,
      maxBuffer: 36e6,
      stdio: ["pipe", "pipe", "pipe"],
    });
  }
  // Speculate on metadata only, never on contents. Keep lookup failures,
  // read order and byte accounting local to explicitly requested objects.
  const metadata = new Map();
  const queried = new WeakSet();
  function describe(ref, ids) {
    const entries = tree(ref);
    if (entries.size > 256)
      return batch(["--batch-check"], ids.join("\n") + "\n").toString().trim().split("\n");
    const missing = new Set(ids.filter(id => !metadata.has(id)));
    if (missing.size && !queried.has(entries)) {
      queried.add(entries);
      for (const { id, type } of entries.values())
        if (type === "blob" && !metadata.has(id)) missing.add(id);
    }
    if (missing.size) {
      const info = batch(["--batch-check"], [...missing].join("\n") + "\n")
        .toString().trim().split("\n");
      for (const row of info) metadata.set(row.split(" ", 1)[0], row);
    }
    return ids.map(id => metadata.get(id) ?? id + " missing");
  }
  function preload(ref, paths) {
    const ids = [
      ...new Set(
        paths
          .map((f) => tree(ref).get(f)?.id)
          .filter((id) => id && !cache.has(id) && !sizes.has(id)),
      ),
    ];
    if (!ids.length) return;
    const info = describe(ref, ids);
    let page;
    for (const row of info) {
      const [id, type, n] = row.split(" ");
      const size = Number(n);
      if (type !== "blob" || !Number.isSafeInteger(size) || size < 0) {
        failures.set(id, type === "missing" ? "Git object missing" : "Unsupported Git object " + type);
        cache.set(id, null);
        continue;
      }
      sizes.set(id, size);
      if (size > (expanded ? 8e6 : 4e6)) continue;
      if (!expanded && bytes + (page?.bytes ?? 0) + size > maxBytes) {
        failures.set(id, "Read budget exhausted (" + maxBytes + " bytes)");
        cache.set(id, null);
        continue;
      }
      if (!page || (expanded && (page.bytes + size > 8e6 || page.ids.length >= 1000))) {
        page = { ids: [], bytes: 0 };
      }
      page.ids.push(id);
      page.bytes += size;
      pages.set(id, page);
    }
    if (page && !expanded) load(page);
  }
  function load(page) {
    if (expanded) {
      while (bytes + page.bytes > maxBytes && resident.size) {
        const oldest = resident.values().next().value;
        resident.delete(oldest);
        for (const id of oldest.ids) cache.delete(id);
        bytes -= oldest.bytes;
        stats.evictions++;
      }
      resident.add(page);
      stats.batches++;
      stats.peakBytes = Math.max(stats.peakBytes, bytes + page.bytes);
    }
    const selected = page.ids;
    const data = batch(["--batch"], selected.join("\n") + "\n");
    bytes += page.bytes;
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
    const size = sizes.get(entry.id);
    const limit = expanded && /\.json$/i.test(f) ? 8e6 : 4e6;
    if (size > limit) throw Error("File exceeds " + limit + " bytes (" + size + ") at " + f);
    if (!cache.has(entry.id) && pages.has(entry.id)) {
      load(pages.get(entry.id));
    }
    const value = cache.get(entry.id);
    if (expanded && size > 4e6) stats.largeJson = large.add(entry.id).size;
    if (!entry.mode.startsWith("100"))
      throw Error("Unsupported Git mode " + entry.mode + " at " + f);
    if (!value) throw Error((failures.get(entry.id) ?? "Git object unavailable") + " at " + f);
    return value;
  }
  function linkPath(ref, f) {
    // Follow only relative Git blob links, without filesystem resolution.
    const original = f;
    const visited = new Set();
    while (tree(ref).get(f)?.mode === "120000") {
      if (visited.has(f) || visited.size >= 12)
        throw Error("Circular or deep Git link at " + original);
      visited.add(f);
      preload(ref, [f]);
      const id = tree(ref).get(f).id;
      if (!cache.has(id) && pages.has(id)) load(pages.get(id));
      const link = cache.get(id)?.toString("utf8");
      if (!link || path.isAbsolute(link))
        throw Error("Unsupported Git link at " + original);
      f = path.join(path.dirname(f), link);
      if (f.startsWith("../") || !tree(ref).has(f))
        throw Error("Unresolved Git link at " + original);
    }
    return f;
  }
  function read(ref, f) {
    return blob(ref, linkPath(ref, f))?.toString("utf8");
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
  read.linkPath = linkPath;
  read.preload = preload;
  read.failure = (ref, f) => reasons.get(ref + ":" + f);
  read.optional = (ref, f) => {
    try {
      return read(ref, f);
    } catch (e) {
      reasons.set(ref + ":" + f, e.message);
      recordGap(r, e.message);
    }
  };
  return {
    expanded,
    readStats: stats,
    files,
    read,
    blob,
    tree,
    preload,
    priorityStore: (budget) => snapshots(git, cwd, env, r, budget, trees, expanded, stats),
  };
}

import { createHash } from "node:crypto";
import { posix as path } from "node:path";

// These cheap import hints affect scheduling only. The language parsers
// still have to confirm every relationship used as evidence.
function imports(source, py) {
  const re = py
    ? /^\s*(?:from|import)\s+([.\w]+)/gm
    : /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\(\s*)['"](\.{1,2}\/[^'"\n]+)['"]/g;
  const items = new Set();
  for (const match of source.matchAll(re)) {
    if (match[1].length > 512 || items.size >= 128)
      return { items: [...items], truncated: true };
    items.add(match[1]);
  }
  return { items: [...items] };
}
function resolve(file, spec, files, py) {
  const dir = path.dirname(file);
  if (py) {
    const depth = spec.match(/^\.*/)[0].length;
    const stem = path.join(
      depth ? dir : "",
      "../".repeat(Math.max(0, depth - 1)),
      spec.slice(depth).replaceAll(".", "/"),
    );
    return [
      stem + ".py",
      stem + "/__init__.py",
      path.join(dir, stem + ".py"),
    ].find((f) => files.has(f));
  }
  const stem = path.join(dir, spec);
  if (files.has(stem)) return stem;
  for (const suffix of [
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".mts",
    ".cts",
  ]) {
    for (const f of [
      stem + suffix,
      stem + "/index" + suffix,
      stem.replace(/\.js$/, "") + suffix,
    ])
      if (files.has(f)) return f;
  }
}

function workspaces(store, r) {
  const files = store.files(r.tree);
  const roots = new Set(),
    markers = new Set();
  for (const f of files) {
    const name = path.basename(f);
    if (
      [
        "package.json",
        "pyproject.toml",
        "Cargo.toml",
        "go.mod",
        "pom.xml",
        "composer.json",
      ].includes(name)
    )
      roots.add(path.dirname(f));
    if (
      [
        "pnpm-workspace.yaml",
        "go.work",
        "lerna.json",
        "nx.json",
        "turbo.json",
        "rush.json",
      ].includes(name)
    )
      markers.add(name);
  }
  if (files.has("package.json")) {
    try {
      const w = JSON.parse(store.read(r.tree, "package.json")).workspaces;
      if (Array.isArray(w) || Array.isArray(w?.packages))
        markers.add("package.json workspaces");
    } catch {
      r.gaps.push("Workspace manifest unavailable or invalid.");
    }
  }
  function owner(f) {
    let p = path.dirname(f);
    while (p !== ".") {
      if (roots.has(p)) return p;
      p = path.dirname(p);
    }
    return roots.has(".") ? "." : undefined;
  }
  const touched = new Set(
    [...r.targetChanges, ...r.sourceChanges, ...r.changes]
      .map(owner)
      .filter(Boolean),
  );
  return {
    owner,
    touched,
    report: {
      monorepo: roots.size > 1 || markers.size > 0,
      markers: [...markers],
      rootCount: roots.size,
      changed: [...touched].slice(0, 100),
      omittedRoots: Math.max(0, touched.size - 100),
    },
  };
}

export function prioritize(modules, changed, store, r, context, connected) {
  // Large non-worker audits have the same module cap but no persistent cache.
  const { index, limits } = context;
  const workspace = workspaces(store, r);
  const stats = {
    workspace: workspace.report,
    eligible: modules.length,
    indexed: 0,
    edges: 0,
    truncatedImports: 0,
    unavailable: 0,
  };
  if (index) r.schedule = stats;
  else r.semantic.schedule = stats;
  const paths = new Set(modules);
  const adjacent = new Map();
  function connect(a, b) {
    if (!adjacent.has(a)) adjacent.set(a, new Set());
    adjacent.get(a).add(b);
  }
  const tree = store.tree(r.tree);
  const candidates = modules.filter((f) => tree.has(f));
  const chosen = candidates.slice(0, limits.indexFiles);
  const graphKey =
    "graph:" +
    createHash("sha256")
      .update(
        JSON.stringify([r.tree, limits.indexBytes, limits.indexFiles, modules]),
      )
      .digest("hex");
  const graph = index?.get("graph", graphKey);
  if (graph) {
    stats.indexed = chosen.length;
    stats.edges = graph.length;
    for (const [file, dest] of graph) {
      connect(file, dest);
      connect(dest, file);
    }
  }
  const rows = new Map();
  for (const file of chosen) {
    const entry = tree.get(file);
    const py = file.endsWith(".py");
    const key =
      entry.mode === "120000"
        ? null
        : "imports:" + (py ? "py" : "js") + entry.id;
    // Retain lightweight per-blob entries for subsequent single-file edits
    // even when the resolved dependency graph can be used directly.
    if (graph) {
      index.retain(key);
      continue;
    }
    const cached = index?.get("index", key);
    rows.set(file, { key, py, cached });
  }
  // Keep the same blob budget on warm and cold runs so cache hits cannot
  // silently change which files fit. Read through the deduplicating store.
  const pairs = [];
  if (!graph) store.preload(r.tree, chosen);
  for (const [file, { key, py, cached }] of rows) {
    const src = store.read.optional(r.tree, file);
    if (src === undefined) {
      stats.unavailable++;
      continue;
    }
    const row = cached ?? imports(src, py);
    index?.remember(key, row);
    stats.indexed++;
    if (row.truncated) stats.truncatedImports++;
    for (const spec of row.items) {
      if (stats.edges >= limits.indexEdges) {
        stats.truncatedImports++;
        break;
      }
      const dest = resolve(file, spec, paths, py);
      if (!dest) continue;
      pairs.push([file, dest]);
      connect(file, dest);
      connect(dest, file);
      stats.edges++;
    }
  }
  stats.indexOmitted = candidates.length - chosen.length;
  if (stats.indexOmitted || stats.truncatedImports || stats.unavailable)
    r.gaps.push(
      index
        ? "Dependency priority index incomplete. See schedule for omitted files and imports."
        : "Dependency priority index incomplete. Some imports could not be ranked.",
    );
  else if (!graph) index?.remember(graphKey, pairs);
  const ranked = new Set([...changed].filter((f) => paths.has(f)));
  stats.changed = ranked.size;
  for (const f of ranked)
    for (const next of adjacent.get(f) ?? []) ranked.add(next);
  stats.connected = ranked.size - stats.changed;
  for (const f of ranked) if (!changed.has(f)) connected.add(f);
  for (const f of modules)
    if (workspace.touched.has(workspace.owner(f))) ranked.add(f);
  for (const f of modules) ranked.add(f);
  const list = [...ranked].slice(0, limits.modules);
  stats.selected = list.length;
  stats.omitted = modules.length - list.length;
  stats.changedOmitted = Math.max(0, stats.changed - list.length);
  return list;
}

// Model literal same-application dependencies only. Never import project Python.
import { posix as path } from "node:path";
const migration = /^(.*?\bmigrations)\/(\d+_[^/]+)\.py$/;
export function migrationGraphs(r, files, read) {
  const dirs = new Set(
    r.changes.map((f) => migration.exec(f)?.[1]).filter(Boolean),
  );
  const checked = new Set();
  const refs = {
    base: r.base,
    target: r.target,
    source: r.source,
    candidate: r.tree,
  };
  for (const dir of dirs) {
    const data = {};
    let supported = true;
    for (const [name, ref] of Object.entries(refs)) {
      const paths = [...files(ref)].filter(
        (f) => migration.exec(f)?.[1] === dir,
      );
      if (paths.length > 600) {
        r.gaps.push("Migration graph limit in " + dir);
        supported = false;
        break;
      }
      const names = new Set(paths.map((f) => path.basename(f, ".py")));
      const graph = new Map();
      read.preload(ref, paths);
      for (const f of paths) {
        const text = read.optional(ref, f) ?? "";
        // Keep the unsquashed lineage only when every replaced file remains.
        const replacements = text.match(/^\s*replaces\s*=\s*\[([\s\S]*?)\]/m);
        if (replacements) {
          const originals = [
            ...replacements[1].matchAll(/,\s*['"](\d+_[^'"]+)['"]/g),
          ].map((m) => m[1]);
          if (originals.length && originals.every((n) => names.has(n)))
            continue;
        }
        const body = text.match(/^\s*dependencies\s*=\s*\[([\s\S]*?)\]/m)?.[1];
        if (
          !/class\s+Migration\(migrations\.Migration\)/.test(text) ||
          body === undefined ||
          /^\s*(?:replaces|run_before)\s*=/m.test(text)
        ) {
          supported = false;
          break;
        }
        const deps = [];
        for (const pair of body
          .replace(/#[^\n]*/g, "")
          .matchAll(
            /\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*,?\s*\)/g,
          )) {
          if (/^\d+_/.test(pair[2])) deps.push([pair[1], pair[2]]);
        }
        graph.set(path.basename(f, ".py"), deps);
      }
      if (!supported) break;
      data[name] = graph;
    }
    if (!supported) continue;
    // A local app can use a custom Django label. Require one unambiguous
    // label supported by the dependency links, even when folders differ.
    const labels = new Map();
    for (const graph of Object.values(data))
      for (const edges of graph.values())
        for (const [label, dep] of edges) {
          if (!graph.has(dep)) continue;
          if (!labels.has(label)) labels.set(label, new Set());
          labels.get(label).add(dep);
        }
    const ranked = [...labels].sort((a, b) => b[1].size - a[1].size);
    if (!ranked.length || ranked[0][1].size === ranked[1]?.[1].size) continue;
    const app = ranked[0][0];
    // A missing dependency may leave a deceptively valid, single leaf.
    const missing = (graph, node, dep) =>
      graph.get(node)?.some(([label, name]) => label === app && name === dep) &&
      !graph.has(dep);
    let unresolved = false;
    for (const [node, edges] of data.candidate) {
      for (const [label, dep] of edges) {
        if (label !== app || !missing(data.candidate, node, dep)) continue;
        unresolved = true;
        if (missing(data.target, node, dep)) continue;
        const states = Object.fromEntries(
          Object.entries(data).map(([name, graph]) => [
            name,
            missing(graph, node, dep)
              ? "missing"
              : graph.get(node)?.some(([l, d]) => l === app && d === dep)
                ? "present"
                : "not-required",
          ]),
        );
        r.findings.push({
          level: "review",
          rule: "migration-parent",
          file: dir + "/" + node + ".py",
          app,
          states,
          origin:
            states.source === "missing"
              ? "incoming"
              : states.base === "missing"
                ? "unverified"
                : "combined-only",
          message:
            "Django migration depends on missing " +
            app +
            "." +
            dep +
            ". Verify the migration graph and any replacements.",
        });
      }
    }
    if (unresolved) continue;
    const leaves = {};
    for (const [name, graph] of Object.entries(data)) {
      const remaining = new Set(graph.keys());
      for (const edges of graph.values())
        for (const [label, dep] of edges)
          if (app === label) remaining.delete(dep);
      leaves[name] = [...remaining];
    }
    if (leaves.candidate.length === 1) checked.add(dir);
    if (leaves.candidate.length < 2 || leaves.target.length > 1) continue;
    const combined =
      leaves.target.length === 1 &&
      leaves.source.length === 1 &&
      leaves.base.length <= 1;
    checked.add(dir);
    const states = Object.fromEntries(
      Object.entries(leaves).map(([name, l]) => [
        name,
        l.length > 1 ? "split" : l.length === 1 ? "single" : "empty",
      ]),
    );
    r.findings.push({
      level: "review",
      rule: "migration-leaves",
      file: dir,
      app,
      leaves,
      states,
      message:
        (combined ? "Both parents have one migration leaf. " : "") +
        "Check competing " +
        app +
        " leaves " +
        leaves.candidate.join(", ") +
        ". Verify dependencies with Django.",
    });
  }
  return checked;
}

// Narrow lexical evidence for explicit storage and wire-name changes.
// Keep this separate from AST findings. No inference about runtime field types.
export function interfaces(r, store) {
  const eligible = (f) =>
    /\.(go|php|sql)$/i.test(f) && !/(^|\/)(vendor|fixtures)\//.test(f);
  const files = [
    ...new Set(
      [...r.targetChanges, ...r.sourceChanges, ...r.changes].filter(eligible),
    ),
  ];
  if (!files.length) return;
  if (files.length > 300)
    r.gaps.push("Wire and SQL scan limited to 300 changed files.");
  const list = files.slice(0, 300);
  const states = {
    base: r.base,
    target: r.target,
    source: r.source,
    candidate: r.tree,
  };
  const data = new Map();
  for (const ref of new Set(Object.values(states))) {
    store.preload(ref, list);
    const facts = new Map();
    data.set(ref, facts);
    for (const file of list) {
      if (!store.files(ref).has(file)) continue;
      const source = store.read.optional(ref, file);
      if (!source) continue;
      const lines = source.split("\n");
      const entries = new Map();
      facts.set(file, entries);
      for (const [i, line] of lines.entries()) {
        if (line.length > 2048) continue;
        function add(kind, name) {
          if (!entries.has(kind + name)) entries.set(kind + name, i + 1);
        }
        if (file.endsWith(".go")) {
          const tag = line.match(
            /^\s*\w+\s+[^\s]+\s+\x60json:"(\w+)(?:,[^"]*)?"\x60/,
          );
          if (tag) add("wire:", tag[1]);
        }
        if (file.endsWith(".php")) {
          for (const m of line.matchAll(/\$\w+\[['"](\w+)['"]\]/g))
            if (!/^\s*(?:\/\/|#|\*)/.test(line)) add("read:", m[1]);
        }
        if (file.endsWith(".sql")) {
          const drop = line.match(
            /^\s*alter\s+table\s+(\w+)\s+drop\s+column\s+(?:if\s+exists\s+)?(\w+)\s*;/i,
          );
          if (drop) add("drop:", (drop[1] + "." + drop[2]).toLowerCase());
          const read = line.match(/^\s*select\s+([\w, ]+)\s+from\s+(\w+)\b/i);
          if (read)
            for (const col of read[1].split(","))
              if (/^\w+$/.test(col.trim()))
                add("query:", (read[2] + "." + col.trim()).toLowerCase());
        }
      }
    }
  }
  const has = (ref, file, key) => data.get(ref).get(file)?.has(key);
  for (const file of list) {
    const go = file.endsWith(".go");
    if (!go && !file.endsWith(".sql")) continue;
    for (const [key, line] of data.get(go ? r.base : r.tree).get(file) ?? []) {
      if (!key.startsWith(go ? "wire:" : "drop:")) continue;
      const name = key.slice(5);
      const issue = (ref) =>
        go
          ? data.get(ref).has(file) && !has(ref, file, key)
          : !!has(ref, file, key);
      if (
        issue(r.base) ||
        !issue(r.tree) ||
        issue(r.target) === issue(r.source)
      )
        continue;
      const consumerKey = (go ? "read:" : "query:") + name;
      for (const client of list) {
        if (
          client === file ||
          !has(r.tree, client, consumerKey) ||
          has(r.base, client, consumerKey) ||
          !has(issue(r.target) ? r.source : r.target, client, consumerKey) ||
          has(issue(r.target) ? r.target : r.source, client, consumerKey)
        )
          continue;
        const rule = go ? "wire-name" : "dropped-column";
        r.edges.push({ from: client, to: file, kind: rule });
        r.findings.push({
          level: "review",
          rule,
          confidence: "low",
          origin: "cross-branch-pattern",
          file: client,
          line: data.get(r.tree).get(client).get(consumerKey),
          producer: file,
          ...(go ? { baseLine: line } : { producerLine: line }),
          message: go
            ? "New PHP key " +
              name +
              " matches a removed Go JSON tag in " +
              file +
              ". Confirm these endpoints are connected."
            : "New SELECT references " +
              name +
              " while " +
              file +
              " drops it. Verify deployment order and database.",
        });
      }
    }
  }
}

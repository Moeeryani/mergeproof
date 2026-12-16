import { posix as path } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { schemaReader } from "./schema.mjs";
import {
  dataFile,
  schemas,
  graphql,
  selections,
  sql,
  prisma,
  protobuf,
} from "./contract-data.mjs";

const key = (...parts) => JSON.stringify(parts);
const http = (kind) => ["rest", "openapi", "openapi-input"].includes(kind);
const route = (name) =>
  name.replace(/\/(?:\{[^/{}]+\}|:[\w]+|<[^/<>]+>)(?=\/|$)/g, "/{}");
const script = /\.[cm]?[jt]sx?$/;
const ignored =
  /(?:^|\/)(?:node_modules|vendor|dist|build|fixtures|__fixtures__|\.git)\//;
const typesAgree = (a, b) =>
  !a || !b || a === b || (a === "number" && b === "integer");

function moduleName(file, mod, paths) {
  if (!mod) return file;
  const stem = path.join(path.dirname(file), mod);
  return [
    stem,
    ...[".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"].flatMap(
      (ext) => [
        stem + ext,
        stem + "/index" + ext,
        stem.replace(/\.js$/, "") + ext,
      ],
    ),
  ].find((f) => paths.has(f));
}

// Each snapshot is indexed independently. Candidate uses are checked against
// each tree's own declarations, including uses absent in earlier snapshots.
function index(ref, store, list, get, documents, readSchema, gap) {
  const unavailable = new Set();
  const defs = new Map(),
    uses = [],
    operations = [],
    tables = new Map(),
    edges = [];
  let count = 0;
  const paths = store.files(ref);
  const budget = () => {
    if (++count > 20000) throw Error("Contract index limit");
  };
  const from =
    (file) =>
    (kind, name, extra = {}) => {
      budget();
      if (typeof name !== "string" || !name || name.length > 512) {
        gap("Invalid or oversized contract name in " + file);
        return;
      }
      if (http(kind)) name = route(name);
      const fact = { file, kind, name, ...extra };
      if (kind === "migration") {
        if (extra.provider !== file)
          edges.push({
            from: file,
            to: extra.provider,
            kind: "migration",
            symbol: name,
          });
        return;
      }
      if ((extra.read?.length ?? 0) > 1000 || (extra.write?.length ?? 0) > 1000)
        throw Error("Contract field limit");
      if (extra.define) {
        if (extra.fields) {
          if (extra.fields.length > 1000) throw Error("Contract field limit");
          fact.fields = new Map(extra.fields);
        }
        const id = key(kind, name);
        if (!defs.has(id)) defs.set(id, []);
        defs.get(id).push(fact);
      } else uses.push(fact);
    };
  const parse = (file, fn) => {
    if (count > 20000) {
      unavailable.add(file);
      return;
    }
    try {
      fn(from(file), (message) => {
        unavailable.add(file);
        gap(message + " in " + file);
      });
    } catch (e) {
      unavailable.add(file);
      gap(
        (/^(Contract (index|field) limit)$/.test(e.message)
          ? e.message
          : "Invalid or unsupported contract") +
          " in " +
          file,
      );
    }
  };
  store.preload(ref, documents);
  for (const file of documents) {
    if (!paths.has(file)) continue;
    parse(file, (add, warn) => {
      const text = store.read.optional(ref, file);
      if (text === undefined) {
        unavailable.add(file);
        return;
      }
      if (text.length > 500000 || text.includes("\0"))
        return warn("Contract size or binary limit");
      if (/(?:^|\/)\.env(?:\.|$)/.test(file)) {
        for (const [i, line] of text.split("\n").entries()) {
          const m = /^\s*(?:export\s+)?([a-zA-Z_]\w*)\s*=/.exec(line);
          if (m) add("env", m[1], { define: true, line: i + 1 });
        }
      } else if (/\.(graphql|gql)$/i.test(file))
        graphql(text, add, operations, warn);
      else if (/\.proto$/i.test(file)) protobuf(text, add, warn);
      else if (/\.prisma$/i.test(file)) prisma(text, add, warn);
      else if (/\.sql$/i.test(file)) sql(text, add, tables, file, warn);
      else {
        const doc = readSchema(ref, file);
        if (doc === null) unavailable.add(file);
        else schemas(file, doc, add);
      }
    });
  }
  for (const [name, table] of tables)
    parse(table.file, (add) => add("sql", name, { ...table, define: true }));
  for (const op of operations)
    parse("GraphQL operation", () =>
      selections(op, (name) => defs.get(key("graphql", name))?.[0]),
    );
  for (const file of list) {
    const model = get(ref, file);
    if (!model) {
      if (paths.has(file)) unavailable.add(file);
      continue;
    }
    parse(file, (add, warn) => {
      for (const { method, path, line } of model.routes ?? [])
        add("rest", method + " " + path, { define: true, line });
      if (file.endsWith(".py")) {
        for (const [name, def] of Object.entries(model.defs))
          add("function", file + "#" + name, { define: true, line: def.line });
        for (const call of model.calls) {
          if (!Object.hasOwn(model.bindings, call.name)) continue;
          const [mod, fn] = model.bindings[call.name];
          const dots = mod.match(/^\.*/)[0].length;
          const stem = path.join(
            dots ? path.dirname(file) : "",
            "../".repeat(Math.max(0, dots - 1)),
            mod.slice(dots).replaceAll(".", "/"),
          );
          const target = [stem + ".py", stem + "/__init__.py"].find((f) =>
            paths.has(f),
          );
          if (target) add("function", target + "#" + fn, { line: call.line });
        }
      }
      if (script.test(file)) {
        for (const [name, local] of Object.entries(model.exports)) {
          if (Object.hasOwn(model.defs, local))
            add("function", file + "#" + name, {
              define: true,
              line: model.defs[local].line,
            });
        }
        for (const [mod] of Object.values(model.bindings).concat(
          Object.values(model.forward),
        )) {
          if (!mod.startsWith(".")) continue;
          const to = moduleName(file, mod, paths);
          if (to && file !== to) edges.push({ from: file, to, kind: "import" });
        }
      }
      if (model.facts?.length > 5000) warn("Script fact limit");
      for (const { kind, name, ...rest } of model.facts?.slice(0, 5000) ?? []) {
        if (kind === "sql-query") {
          sql(name, add, tables, file, warn, rest.line);
          continue;
        }
        if (["interface", "function", "ts-enum"].includes(kind)) {
          const target = moduleName(file, rest.module, paths);
          if (target) add(kind, target + "#" + name, rest);
        } else add(kind, name, rest);
      }
    });
  }
  // Prefer an exact route before matching one path parameter per segment.
  const templates = new Map();
  for (const [id, items] of defs) {
    const { kind, name } = items[0];
    if (http(kind) && name.includes("/{}")) {
      if (!templates.has(kind)) templates.set(kind, []);
      templates.get(kind).push([id, name.split("/")]);
    }
  }
  const interfaces = new Map();
  for (const fact of uses)
    if (fact.kind === "interface")
      interfaces.set(key(fact.file, fact.name.split("#").at(-1)), fact.name);
  const checks = new Map();
  let work = 0;
  for (const use of uses) {
    let { kind, name, file, line, read = [], write } = use;
    let id = key(kind, name);
    if (http(kind) && !defs.has(id)) {
      const parts = name.split("/");
      work += templates.get(kind)?.length ?? 0;
      if (work > 500000) {
        gap("Impact matching limit reached.");
        break;
      }
      const matches =
        templates
          .get(kind)
          ?.filter(
            ([, pattern]) =>
              pattern.length === parts.length &&
              pattern.every(
                (part, i) => part === parts[i] || (part === "{}" && parts[i]),
              ),
          ) ?? [];
      if (matches.length > 1) {
        gap("Ambiguous HTTP route in " + file);
        continue;
      }
      if (matches.length) id = matches[0][0];
    }
    const matches = defs.get(id) ?? [];
    const provider = matches[0];
    work +=
      matches.length +
      read.length +
      (write?.length ?? 0) +
      (write ? (matches[0]?.fields?.size ?? 0) : 0);
    if (work > 500000) {
      gap("Impact matching limit reached.");
      break;
    }
    const errors = [];
    const fields = provider?.fields;
    if (!provider) errors.push("missing provider");
    else {
      if (matches.length > 100) {
        gap("Impact provider limit in " + file);
        continue;
      }
      for (const item of matches)
        if (item.file !== file && edges.length < 20000)
          edges.push({
            from: file,
            to: item.file,
            kind,
            symbol: name,
            line,
            producerLine: item.line,
          });
      if (fields) {
        for (const field of read)
          if (!fields.has(field)) errors.push("missing " + field);
        if (write) {
          const sent = new Map(write);
          for (const [k, v] of fields)
            if (!v.optional && !sent.has(k)) errors.push("missing " + k);
          for (const [k, v] of sent) {
            if (!fields.has(k)) {
              if (provider.closed) errors.push("extra " + k);
            } else if (!typesAgree(v.type, fields.get(k).type))
              errors.push("type of " + k);
          }
        }
        if (use.expected) {
          const local = interfaces.get(key(file, use.expected));
          const expected = defs.get(key("interface", local))?.[0];
          work += expected?.fields?.size ?? 0;
          for (const [k, v] of expected?.fields ?? []) {
            if (!fields.has(k)) {
              if (!v.optional) errors.push("missing " + k);
            } else if (!typesAgree(v.type, fields.get(k).type))
              errors.push("type of " + k);
          }
        }
      }
    }
    const identity = key(file, kind, name);
    if (!checks.has(identity))
      checks.set(identity, {
        kind,
        name,
        file,
        line,
        provider,
        errors: new Map(),
        ambiguous: matches.length > 1 && kind !== "env",
      });
    const issues = checks.get(identity).errors;
    for (const message of errors)
      if (!issues.has(message)) issues.set(message, line);
    if (edges.length >= 20000) {
      gap("Impact edge collection limit reached.");
      break;
    }
  }
  return { defs, checks, edges, unavailable };
}

function delta(a, b) {
  const changes = [];
  if (!a.fields || !b.fields) return changes;
  const removed = [...a.fields.keys()].filter((k) => !b.fields.has(k));
  const added = [...b.fields.keys()].filter((k) => !a.fields.has(k));
  const rename =
    removed.length === 1 &&
    added.length === 1 &&
    equal(a.fields.get(removed[0]), b.fields.get(added[0]));
  if (rename) changes.push("possible rename " + removed[0] + " → " + added[0]);
  else {
    for (const k of removed) changes.push("missing " + k);
    for (const k of added) changes.push("extra " + k);
  }
  for (const [k, v] of b.fields) {
    const old = a.fields.get(k);
    if (!old) continue;
    if (!equal(old.type, v.type)) changes.push("type of " + k);
    if (old.optional !== v.optional) changes.push("optionality of " + k);
    if (old.tag !== v.tag) changes.push("wire number of " + k);
    if (old.value !== v.value || !equal(old.choices, v.choices))
      changes.push("enum meaning of " + k);
  }
  return changes;
}

export function impactGraph(r, store, list, get, refs) {
  const changed = new Set([
    ...r.targetChanges,
    ...r.sourceChanges,
    ...r.changes,
  ]);
  const docs = new Set();
  for (const ref of Object.values(refs))
    for (const f of store.files(ref))
      if (dataFile(f) && !ignored.test(f)) docs.add(f);
  const gap = (message) => {
    if (r.gaps.length < 100 && !r.gaps.includes(message)) r.gaps.push(message);
  };
  const files = [...docs]
    .sort()
    .sort((a, b) => Number(changed.has(b)) - Number(changed.has(a)))
    .slice(0, 1000)
    .sort();
  if (files.length < docs.size)
    gap("Impact scan limited to 1000 contract files.");
  const views = {};
  // Only the candidate contributes live schema edges. Earlier revisions
  // supply evidence and may have pointed to completely different files.
  const roots = new Set(files);
  r.edges = r.edges.filter((e) => e.kind !== "$ref" || !roots.has(e.from));
  for (const [name, ref] of Object.entries(refs)) {
    const readSchema = schemaReader(
      { gaps: r.gaps, edges: name === "candidate" ? r.edges : [] },
      store.read,
    );
    views[name] = index(ref, store, list, get, files, readSchema, gap);
  }
  const { target, candidate } = views;
  const impact = (r.impact = {
    documents: files.length,
    modules: list.length,
    declarations: candidate.defs.size,
    unmatched: 0,
    checks: [],
    changes: [],
    affected: [],
  });
  const statesFor = (fn) =>
    Object.fromEntries(Object.entries(views).map(([k, v]) => [k, fn(v)]));
  function observe(rule, item, states, message, producer) {
    if (impact.checks.length >= 5000) {
      gap("Impact comparison limit reached.");
      return;
    }
    const { file, line, kind, name } = item;
    impact.checks.push({
      file,
      line,
      kind,
      name,
      rule,
      states,
      detail: message,
      producer: producer?.file,
    });
    if (states.candidate !== "fail" || states.target === "fail") return;
    const origin =
      states.source === "pass" && states.target === "pass"
        ? "combined-only"
        : states.source === "fail"
          ? "incoming"
          : "unverified";
    r.findings.push({
      level: "review",
      rule,
      file,
      line,
      origin,
      states,
      producer: producer?.file,
      producerLine: producer?.line,
      message: kind + " " + name + " · " + message,
    });
  }
  const links = new Map();
  function link(e) {
    const id = key(e.from, e.to, e.kind, e.symbol);
    if (links.has(id)) return;
    if (links.size >= 10000) {
      gap("Impact graph limited to 10000 edges.");
      return;
    }
    links.set(id, e);
  }
  for (const e of [...r.edges, ...candidate.edges]) link(e);
  for (const [id, c] of candidate.checks) {
    const lookup = (v) => v.checks.get(id);
    const producer =
      c.provider ??
      Object.values(views)
        .map((v) => lookup(v)?.provider ?? v.defs.get(key(c.kind, c.name))?.[0])
        .find(Boolean);
    if (!producer) {
      // A literal HTTP request can bind either to a handler or to its API
      // description. Do not count a second speculative lookup as a gap.
      if (
        c.kind === "openapi" &&
        candidate.checks.get(key(c.file, "rest", c.name))?.provider
      )
        continue;
      if (
        c.kind === "rest" &&
        candidate.checks.get(key(c.file, "openapi", c.name))?.provider
      )
        continue;
      impact.unmatched++;
      continue;
    }
    if (
      !c.provider &&
      producer.file !== c.file &&
      !candidate.unavailable.has(producer.file)
    )
      link({
        from: c.file,
        to: producer.file,
        kind: c.kind,
        symbol: c.name,
        missing: true,
      });
    if (c.ambiguous) gap("Ambiguous " + c.kind + " provider for " + c.name);
    // Do not let one pre-existing mismatch mask a second, unrelated
    // regression on the same provider. Track each predicate independently.
    const issues = new Set();
    for (const v of Object.values(views))
      for (const issue of lookup(v)?.errors.keys() ?? []) issues.add(issue);
    if (!issues.size) issues.add("");
    for (const issue of issues) {
      const states = statesFor((v) => {
        const hit = lookup(v);
        if (
          hit?.ambiguous ||
          v.unavailable.has(c.file) ||
          v.unavailable.has(hit?.provider?.file ?? producer.file)
        )
          return "unknown";
        return hit?.errors.has(issue) ? "fail" : "pass";
      });
      const rule =
        issue === "missing provider"
          ? "dependency-removed"
          : "contract-mismatch";
      observe(
        rule,
        { ...c, line: c.errors.get(issue) ?? c.line },
        states,
        issue,
        producer,
      );
    }
  }
  for (const [id, items] of candidate.defs) {
    const current = items[0],
      old = target.defs.get(id)?.[0];
    if (current.kind === "rest") {
      const spec = candidate.defs.get(key("openapi", current.name));
      if (items.length === 1 && spec?.length === 1)
        link({
          from: current.file,
          to: spec[0].file,
          kind: "openapi",
          symbol: current.name,
        });
    }
    if (["rest", "openapi"].includes(current.kind) && items.length > 1) {
      const states = statesFor((v) =>
        (v.defs.get(id)?.length ?? 0) > 1 ? "fail" : "pass",
      );
      if (items[1].file !== current.file || current.kind === "openapi")
        observe(
          "path-collision",
          items[1],
          states,
          "multiple handlers or equivalent paths",
          current,
        );
    }
    if (!old || items.length !== 1 || target.defs.get(id).length !== 1)
      continue;
    const changes = delta(old, current);
    if (!changes.length) continue;
    const { kind, name, file, line } = current;
    impact.changes.push({
      kind,
      name,
      file,
      line,
      changes: changes.slice(0, 50),
    });
    if (changes.length > 50)
      gap("Contract change list limited to 50 fields in " + file);
    const risks = changes.filter(
      (x) =>
        !x.startsWith("extra ") ||
        (["interface", "openapi-input", "json-schema"].includes(kind) &&
          !current.fields.get(x.slice(6))?.optional),
    );
    if (risks.length) {
      const relevant = new Set(risks);
      const states = statesFor((v) => {
        const def = v.defs.get(id)?.[0];
        if (!def) return "unknown";
        return delta(old, def).some((x) => relevant.has(x)) ? "fail" : "pass";
      });
      observe("contract-drift", current, states, risks.slice(0, 10).join(", "));
    }
  }
  // A pairing is only a rename hint when the same module loses one
  // function and gains exactly one. Never infer identity by position.
  const byFile = new Map();
  for (const [view, side, other] of [
    [target, "removed", candidate],
    [candidate, "added", target],
  ]) {
    for (const [id, [fn]] of view.defs) {
      if (fn.kind !== "function" || other.defs.has(id)) continue;
      if (!byFile.has(fn.file)) byFile.set(fn.file, { removed: [], added: [] });
      byFile.get(fn.file)[side].push(fn);
    }
  }
  for (const { removed, added } of byFile.values())
    if (removed.length === 1 && added.length === 1) {
      const fn = removed[0],
        name = added[0].name;
      observe(
        "function-rename",
        added[0],
        statesFor((v) =>
          v.defs.has(key("function", fn.name)) ? "pass" : "fail",
        ),
        "possible rename from " + fn.name,
      );
    }
  r.edges = [...links.values()];
  const reverse = new Map();
  for (const e of r.edges) {
    if (!reverse.has(e.to)) reverse.set(e.to, new Set());
    reverse.get(e.to).add(e.from);
  }
  const visited = new Set(changed);
  for (const f of visited)
    for (const next of reverse.get(f) ?? [])
      if (!visited.has(next)) {
        visited.add(next);
        impact.affected.push(next);
      }
}

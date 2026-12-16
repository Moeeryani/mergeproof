import { parseData, lookup } from "./data.mjs";
import { migrationGraphs } from "./migrations.mjs";
import { apiFile, schemaReader } from "./schema.mjs";
import { posix as path } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";

// Match a complete Git hunk. A separator after the closing marker does
// not belong to that hunk. Diff3 ancestor lines leave the state unchanged.
function markerLine(text) {
  if (!text.includes("<<<<<<<")) return;
  let start, width, divided;
  let line = 0;
  for (const row of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    line++;
    const token = /^(<{7,}|>{7,})(?:[ \t].*)?$|^(={7,})[ \t]*$/.exec(row);
    if (!token) continue;
    const mark = token[1] ?? token[2];
    if (mark[0] === "<") {
      start = line;
      width = mark.length;
      divided = false;
    } else if (start && mark.length === width) {
      if (mark[0] === "=") divided = true;
      else if (divided) return start;
      else start = undefined;
    }
  }
}

// Node tries conditions in declaration order. Subpath keys are unordered,
// and conditions after a matching default string cannot change resolution.
function exportOrderChanged(a, b) {
  if (!a || typeof a !== "object") return false;
  const keys = Object.keys(a);
  if (!Array.isArray(a) && !keys.some(k => k.startsWith("."))) {
    const order = obj => {
      const names = Object.keys(obj);
      const stop = names.indexOf("default");
      return stop >= 0 && typeof obj.default === "string"
        ? names.slice(0, stop + 1) : names;
    };
    if (!equal(order(a), order(b))) return true;
  }
  return keys.some(k => exportOrderChanged(a[k], b[k]));
}

export const ops = {
  equal,
  subset: (l, r) =>
    Array.isArray(l) &&
    Array.isArray(r) &&
    l.every((x) => r.some((y) => equal(x, y))),
  contains: (l, r) => Array.isArray(l) && l.some((x) => equal(x, r)),
  lte: (l, r) => Number.isFinite(l) && Number.isFinite(r) && l <= r,
  different: (l, r) => !equal(l, r),
};
export function analyze(r, files, read) {
  const { source: b, target: a, tree: t, base } = r,
    changes = new Set(r.changes);
  const finding = (level, rule, file, message, extra = {}) =>
    r.findings.push({ level, rule, file, message, ...extra });
  const json = (ref, file) => parseData(file, read(ref, file));
  const config = ".mergeproof.json";
  // Trust the target policy. A source change cannot silently disable a required check.
  if (changes.has(config))
    r.gaps.push(
      "Policy changed. Inspect the new rules separately. Only target policy is enforced.",
    );
  if (files(a).has(config)) {
    const rules = json(a, config).rules;
    if (!Array.isArray(rules) || !rules.length || rules.length > 200)
      throw Error("Expected 1–200 policy rules");
    const ids = new Set();
    for (const { id, left, right, op } of rules) {
      if (
        typeof id !== "string" ||
        !id ||
        ids.has(id) ||
        !Object.hasOwn(ops, op)
      )
        throw Error("Invalid policy rule or duplicate ID");
      ids.add(id);
      for (const side of [left, right])
        if (
          !side ||
          typeof side.file !== "string" ||
          !/\.(json|ya?ml)$/i.test(side.file) ||
          typeof side.pointer !== "string"
        )
          throw Error("Invalid data endpoint");
      r.edges.push({ from: left.file, to: right.file, kind: id });
      const probe = (ref) => {
        const val = (side) =>
          files(ref).has(side.file)
            ? lookup(
                parseData(side.file, read(ref, side.file)),
                side.pointer,
                side.selectors,
              )
            : undefined;
        const x = val(left),
          y = val(right);
        return x === undefined || y === undefined
          ? "missing"
          : ops[op](x, y)
            ? "pass"
            : "mismatch";
      };
      const states = Object.fromEntries(
        Object.entries({ base, target: a, source: b, candidate: t }).map(
          ([name, ref]) => [name, probe(ref)],
        ),
      );
      r.probes ??= [];
      r.probes.push({ id, states, op, left, right });
      if (states.candidate !== "pass") {
        const combined = states.source === "pass" && states.target === "pass";
        finding(
          states.target === "pass" ? "break" : "review",
          id,
          left.file,
          (combined ? "Both parents pass. " : "") +
            left.pointer +
            " " +
            op +
            " " +
            right.file +
            "#" +
            right.pointer +
            " → " +
            states.candidate,
          { states },
        );
      }
    }
  }
  const verifiedGraphs = migrationGraphs(r, files, read);
  const seen = new Map(),
    names = new Map();
  for (const f of files(t)) {
    const low = f.toLowerCase(),
      prior = names.get(low);
    if (prior && (changes.has(f) || changes.has(prior)))
      finding(
        "review",
        "case-collision",
        f,
        "Case-insensitive path overlaps " + prior,
      );
    names.set(low, f);
    const m = f.match(
      /^(.*\/(?:migrations?|versions)|migrations?)\/(\d+)[_-].*\.(sql|py|js|ts)$/i,
    );
    if (m) {
      const k = m[1] + "/" + m[2],
        other = seen.get(k);
      if (
        other &&
        !(
          verifiedGraphs.has(m[1]) &&
          f.endsWith(".py") &&
          other.endsWith(".py")
        ) &&
        (changes.has(f) || changes.has(other))
      )
        finding(
          "review",
          "migration-order",
          f,
          "Sequence also used by " + other,
        );
      seen.set(k, f);
      if (changes.has(f) && files(a).has(f))
        finding(
          "review",
          "migration-edit",
          f,
          "Existing migration changed. Verify applied ledgers.",
        );
    }
  }
  const inspect = [...changes].filter(
    (f) =>
      files(t).has(f) &&
      /\.(?:[cm]?[jt]sx?|json|ya?ml|go|rs|py|rb|php|java|sql|css|html|cs|cpp|c|h|kt|swift|vue|svelte)$/i.test(
        f,
      ),
  );
  if (inspect.length > 3000)
    r.gaps.push("Conflict marker scan limited to 3,000 changed files.");
  read.preload(t, inspect.slice(0, 3000));
  for (const f of inspect.slice(0, 3000)) {
    const text = read.optional(t, f);
    if (!text) continue;
    const line = markerLine(text);
    if (line)
      finding(
        "break",
        "committed-conflict",
        f,
        "Unresolved Git markers in candidate",
        { line },
      );
  }
  const schema = schemaReader(r, read);
  const manifests = new Set(changes);
  if ([...changes].some((f) => /\.(json|ya?ml)$/i.test(f))) {
    const roots = [...files(a)].filter((f) => apiFile.test(f));
    if (roots.length > 40)
      r.gaps.push("Reference scan limited to 40 additional OpenAPI roots.");
    for (const f of roots.slice(0, 40)) manifests.add(f);
  }
  for (const f of manifests) {
    if (/(^|\/)migrations?\/.*\.sql$/.test(f) && !files(t).has(f))
      finding(
        "review",
        "migration-delete",
        f,
        "Migration removed. Verify applied history.",
      );
    if (!apiFile.test(f) && !/(^|\/)package\.json$/.test(f)) continue;
    if (!files(a).has(f)) continue;
    if (!files(t).has(f)) {
      finding(
        "review",
        "manifest-removed",
        f,
        "Check consumers of the removed manifest",
      );
      continue;
    }
    if (path.basename(f) === "package.json") {
      let old, next;
      try {
        next = json(t, f);
      } catch {
        r.gaps.push("Invalid candidate manifest in " + f);
        continue;
      }
      try {
        old = json(a, f);
      } catch {
        r.gaps.push("Invalid target manifest in " + f);
        continue;
      }
      if ([old, next].some(x => !x || typeof x !== "object" || Array.isArray(x))) {
        r.gaps.push("Expected a manifest object in " + f);
        continue;
      }
      for (const k of [
        "engines",
        "exports",
        "main",
        "type",
        "peerDependencies",
      ])
        if (!equal(old[k], next[k]) || (k === "exports" && exportOrderChanged(old[k], next[k])))
          finding("review", "package-contract", f, "Check consumers of " + k);
      continue;
    }
    const old = schema(a, f),
      next = schema(t, f);
    if (!old || !next) continue;
    function compare(s, n, name, depth = 0) {
      if (depth > 25) {
        r.gaps.push("Schema nesting limit in " + f);
        return;
      }
      if (!n) {
        finding("review", "schema-removed", f, name + " removed");
        return;
      }
      if (!s) return;
      for (const k of [
        "type",
        "minimum",
        "maximum",
        "minLength",
        "maxLength",
        "pattern",
        "format",
        "default",
        "nullable",
        "enum",
        "allOf",
        "anyOf",
        "oneOf",
        "$ref",
        "additionalProperties",
      ]) {
        if (!equal(s[k], n[k]))
          finding("review", "field-drift", f, name + " changed " + k);
      }
      for (const key of n.required ?? [])
        if (!s.required?.includes(key))
          finding(
            "review",
            "required-field",
            f,
            name + "." + key + " newly required",
          );
      for (const [key, field] of Object.entries(s.properties ?? {})) {
        const q = n.properties?.[key];
        if (!q)
          finding("review", "field-drift", f, name + "." + key + " removed");
        else compare(field, q, name + "." + key, depth + 1);
      }
      if (s.items) compare(s.items, n.items, name + "[]", depth + 1);
    }
    function content(oldBody, newBody, label) {
      if (!oldBody) return;
      if (oldBody.$ref !== newBody?.$ref)
        finding("review", "reference-drift", f, label + " changed reference");
      for (const [mime, media] of Object.entries(oldBody.content ?? {})) {
        if (media.schema)
          compare(
            media.schema,
            newBody?.content?.[mime]?.schema,
            label + " " + mime,
          );
      }
      if (oldBody.schema) compare(oldBody.schema, newBody?.schema, label);
    }
    for (const [url, methods] of Object.entries(old.paths ?? {})) {
      for (const method of Object.keys(methods).filter((x) =>
        /^(get|post|put|delete|patch|options|head|trace)$/.test(x),
      )) {
        const label = method.toUpperCase() + " " + url;
        const prior = methods[method],
          after = next.paths?.[url]?.[method];
        if (!after) {
          finding("break", "route-removed", f, label + " removed");
          continue;
        }
        if (after.requestBody?.required && !prior.requestBody?.required)
          finding("review", "required-body", f, label + " now requires a body");
        content(prior.requestBody, after.requestBody, label + " request");
        for (const [code, response] of Object.entries(prior.responses ?? {})) {
          if (!after.responses?.[code])
            finding(
              "review",
              "response-removed",
              f,
              label + " removed response " + code,
            );
          else content(response, after.responses[code], label + " " + code);
        }
        if (
          !equal(prior.parameters, after.parameters) ||
          !equal(methods.parameters, next.paths[url].parameters)
        )
          finding("review", "parameters", f, label + " changed parameters");
      }
    }
    const schemas = (o) => o.components?.schemas ?? o.definitions ?? {};
    for (const [name, s] of Object.entries(schemas(old)))
      compare(s, schemas(next)[name], name);
  }
  if (r.mode !== "deep") return;
  const scripts = [...files(t)].filter((f) => /\.[cm]?[jt]sx?$/.test(f));
  const relevant = read.importers(t, changes, scripts);
  const indexed = relevant.slice(0, 10000);
  r.importScan = {
    total: scripts.length,
    relevant: relevant.length,
    loaded: 0,
  };
  if (indexed.length < relevant.length)
    r.gaps.push("Dependency scan limited to 10,000 relevant scripts.");
  const all = new Set([...files(a), ...files(t), ...files(b)]);
  read.preload(t, indexed);
  for (const f of indexed) {
    const body = read.optional(t, f);
    if (body !== undefined) r.importScan.loaded++;
    if (!body) continue;
    for (const m of body.matchAll(
      /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\(\s*)['"](\.{1,2}\/[^'"\n]+)['"]/g,
    )) {
      const stem = path.join(path.dirname(f), m[1]);
      const paths = [
        "",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".mjs",
        ".cjs",
        "/index.ts",
        "/index.tsx",
        "/index.js",
      ].map((ext) => stem + ext);
      if (stem.endsWith(".js"))
        paths.push(stem.slice(0, -3) + ".ts", stem.slice(0, -3) + ".tsx");
      const dest = paths.find((p) => files(t).has(p)),
        prior = paths.find((p) => all.has(p));
      if (
        dest &&
        (changes.has(dest) || changes.has(f)) &&
        /\.[cm]?tsx?$/.test(dest) &&
        /\.[cm]?tsx?$/.test(f)
      ) {
        const prefix = body.slice(Math.max(0, m.index - 500), m.index);
        const named = prefix.match(
          /(?:import|export)\s+(?:type\s+)?\{([^{}]+)\}\s*$/,
        );
        if (named) {
          const before = [read.optional(a, dest), read.optional(b, dest)]
            .filter(Boolean)
            .join("\n");
          const after = read.optional(t, dest);
          const exported = (text) =>
            new Set(
              [
                ...text.matchAll(
                  /\bexport\s+(?:declare\s+)?(?:type|interface|class|enum|function|const)\s+(\w+)/g,
                ),
              ].map((m) => m[1]),
            );
          const was = exported(before),
            now = exported(after ?? "");
          for (const part of named[1].split(",")) {
            const key = part
              .trim()
              .replace(/^type\s+/, "")
              .split(/\s+/)[0];
            if (after && was.has(key) && !now.has(key))
              finding(
                "review",
                "typed-consumer",
                f,
                "Verify named import " + key + " from " + dest,
                { line: body.slice(0, m.index).split("\n").length },
              );
          }
        }
      }
      if (!dest && prior && (changes.has(prior) || changes.has(f)))
        finding(
          "review",
          "deleted-import",
          f,
          "Relative import still references " + prior,
          { line: body.slice(0, m.index).split("\n").length },
        );
      if ((dest || prior) && (changes.has(f) || changes.has(dest || prior)))
        r.edges.push({ from: f, to: dest || prior, kind: "import" });
    }
  }
}

import { posix as path } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";

function lookup(obj, pointer) {
  if (pointer === "") return obj;
  if (typeof pointer !== "string" || !pointer.startsWith("/"))
    throw Error("Expected JSON pointer");
  for (const part of pointer.slice(1).split("/")) {
    const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
    if (obj == null || !Object.hasOwn(obj, key)) return undefined;
    obj = obj[key];
  }
  return obj;
}
const ops = {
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
  const json = (ref, file) => JSON.parse(read(ref, file));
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
          !side.file.endsWith(".json") ||
          typeof side.pointer !== "string"
        )
          throw Error("Invalid JSON endpoint");
      r.edges.push({ from: left.file, to: right.file, kind: id });
      const probe = (ref) => {
        const val = (side) =>
          files(ref).has(side.file)
            ? lookup(json(ref, side.file), side.pointer)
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
      if (other && (changes.has(f) || changes.has(other)))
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
  for (const f of changes) {
    if (/(^|\/)migrations?\/.*\.sql$/.test(f) && !files(t).has(f))
      finding(
        "review",
        "migration-delete",
        f,
        "Migration removed. Verify applied history.",
      );
    if (
      !/(^|\/)(openapi|swagger)([.-].*)?\.json$/i.test(f) &&
      !/(^|\/)package\.json$/.test(f)
    )
      continue;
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
    const old = json(a, f),
      next = json(t, f);
    if (f.endsWith("package.json")) {
      for (const k of [
        "engines",
        "exports",
        "main",
        "type",
        "peerDependencies",
      ])
        if (!equal(old[k], next[k]))
          finding("review", "package-contract", f, "Check consumers of " + k);
      continue;
    }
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
  if (scripts.length > 1500)
    r.gaps.push("Relative import scan limited to first 1500 JS/TS files.");
  const all = new Set([...files(a), ...files(t)]);
  for (const f of scripts.slice(0, 1500)) {
    const body = read(t, f);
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
      if (!dest && prior && changes.has(prior))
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

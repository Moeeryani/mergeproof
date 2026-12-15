import { posix as path } from "node:path";
import { parseDocument } from "./vendor/yaml.mjs";

export const apiFile = /(^|\/)(openapi|swagger)([.-].*)?\.(json|ya?ml)$/i;
// Resolve only documents from the pinned Git tree. Never fetch network references.
export function schemaReader(r, read) {
  const docs = new Map();
  const gap = (m) => {
    if (!r.gaps.includes(m) && r.gaps.length < 100) r.gaps.push(m);
  };
  function doc(ref, file) {
    const key = ref + ":" + file;
    if (!docs.has(key)) {
      const raw = read(ref, file);
      if (!raw) throw Error("Missing document");
      if (/\.ya?ml$/i.test(file)) {
        const yaml = parseDocument(raw, {
          logLevel: "silent",
          schema: "core",
          strict: true,
          prettyErrors: false,
        });
        if (yaml.errors.length || yaml.warnings.length)
          throw Error("Invalid YAML");
        docs.set(key, yaml.toJS({ maxAliasCount: 0, mapAsMap: false }));
      } else docs.set(key, JSON.parse(raw));
    }
    return docs.get(key);
  }
  return (ref, file) => {
    let budget = 30000;
    const active = new Set();
    function visit(node, origin, depth) {
      if (!node || typeof node !== "object") return node;
      if (--budget < 0 || depth > 50) throw Error("Schema limit");
      const out = Array.isArray(node) ? [] : Object.create(null);
      if (typeof node.$ref === "string") {
        const [relative, fragment = ""] = node.$ref.split("#");
        const f = relative ? path.join(path.dirname(origin), relative) : origin;
        const key = f + "#" + fragment;
        if (!active.has(key)) {
          active.add(key);
          try {
            if (
              relative &&
              (/[:\\?]/.test(relative) ||
                relative.startsWith("/") ||
                f.startsWith("../") ||
                !/\.(json|ya?ml)$/i.test(f))
            )
              throw Error();
            let target = doc(ref, f);
            if (fragment && !fragment.startsWith("/")) throw Error();
            for (const part of fragment.split("/").slice(1)) {
              const k = decodeURIComponent(part)
                .replaceAll("~1", "/")
                .replaceAll("~0", "~");
              if (!target || !Object.hasOwn(target, k)) throw Error();
              target = target[k];
            }
            Object.assign(out, visit(target, f, depth + 1));
            if (
              f !== origin &&
              !r.edges.some(
                (e) => e.kind === "$ref" && e.from === origin && e.to === f,
              )
            )
              r.edges.push({ from: origin, to: f, kind: "$ref" });
          } catch {
            gap("Unresolved schema reference in " + origin);
          } finally {
            active.delete(key);
          }
        }
      }
      for (const [k, v] of Object.entries(node))
        out[k] = visit(v, origin, depth + 1);
      return out;
    }
    try {
      return visit(doc(ref, file), file, 0);
    } catch {
      gap("Invalid or oversized schema in " + file);
      return null;
    }
  };
}

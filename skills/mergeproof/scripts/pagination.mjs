// An inferred limit describes a raw request. Only discount it for a standalone
// consumer that demonstrably exports the capped value of this exact pair.
import { posix as path } from "node:path";
import { parse } from "./vendor/babel.mjs";

function importsOfCap(file, source) {
  const { program } = parse(source, { sourceType: "module" });
  if (program.body.length !== 3 || program.directives.length) return;
  const [first, second, out] = program.body;
  const inputs = new Map();
  for (const stmt of [first, second]) {
    if (stmt.type !== "ImportDeclaration" || stmt.specifiers.length !== 1 ||
        stmt.specifiers[0].type !== "ImportDefaultSpecifier") return;
    const name = stmt.specifiers[0].local.name;
    const spec = stmt.source.value;
    // No URL escapes, aliases, queries, traversal outside the Git tree or
    // non-JSON import attributes. Paths are resolved without touching disk.
    if (name === "Math" || !/^\.\.?\/[a-zA-Z0-9_./-]+\.json$/.test(spec)) return;
    const dest = path.join(path.dirname(file), spec);
    if (dest.startsWith("../") || path.relative(path.dirname(file), dest) !==
        spec.replace(/^\.\//, "")) return;
    const attrs = stmt.attributes ?? [];
    if (attrs.length && (attrs.length !== 1 || attrs[0].key.name !== "type" ||
        attrs[0].value.value !== "json")) return;
    inputs.set(name, dest);
  }
  let call = out.declaration;
  if (out.type === "ExportNamedDeclaration") {
    if (call?.kind !== "const" || call.declarations.length !== 1) return;
    const { id, init } = call.declarations[0];
    if (id.type !== "Identifier" || id.name === "Math") return;
    call = init;
  } else if (out.type !== "ExportDefaultDeclaration") return;
  if (call?.type !== "CallExpression" || call.arguments.length !== 2) return;
  const c = call.callee;
  if (c.type !== "MemberExpression" || c.computed ||
      c.object.type !== "Identifier" || c.object.name !== "Math" ||
      c.property.name !== "min") return;
  const fields = new Map();
  for (const arg of call.arguments) {
    if (arg.type !== "MemberExpression" || arg.computed ||
        arg.object.type !== "Identifier") return;
    fields.set(arg.property.name, inputs.get(arg.object.name));
  }
  const request = fields.get("pageSize"), provider = fields.get("maxPageSize");
  if (request && provider && request !== provider) return { request, provider };
}

export function paginationCap(refs, { tree, read }) {
  let file, id;
  for (const ref of refs) {
    const entries = tree(ref);
    if (entries.size > 256) return;
    let module;
    for (const [name, entry] of entries) {
      if (!entry.mode.startsWith("100")) return;
      if (/\.(?:md|json)$/.test(name)) continue;
      if (module || !/\.m?js$/.test(name)) return;
      module = name;
      if (file && (module !== file || entry.id !== id)) return;
      file = name;
      id = entry.id;
    }
    if (!module) return;
  }
  const source = read.optional(refs[0], file);
  if (!source || source.length > 8192) return;
  try {
    return importsOfCap(file, source);
  } catch {
    // Inconclusive evidence must leave the ordinary warning in place.
  }
}

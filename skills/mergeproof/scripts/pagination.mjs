// Trust only a single unchanged consumer that binds both exact JSON inputs.
import { posix as path } from "node:path";
import { parse } from "./vendor/babel.mjs";

const identifier = (node, name) => node?.type === "Identifier" && node.name === name;
function binding(inputs, node, key) {
  if (node?.type === "MemberExpression" && !node.computed &&
      node.object.type === "Identifier" && identifier(node.property, key))
    return inputs.get(node.object.name);
}

function onlyStatement(node) {
  if (node.type !== "BlockStatement") return node;
  if (node.body.length === 1) return node.body[0];
}

// A local copy may be clamped before export. Do not generalize this to a
// mutation on the input object, an extra use, or a different exported value.
function assignedCap(inputs, declaration, branch, out) {
  if (declaration.type !== "VariableDeclaration" || declaration.kind !== "let" ||
      declaration.declarations.length !== 1 || branch.type !== "IfStatement" ||
      branch.alternate || out.type !== "ExportDefaultDeclaration") return;
  const { id, init } = declaration.declarations[0];
  if (id.type !== "Identifier" || !identifier(out.declaration, id.name)) return;
  const stmt = onlyStatement(branch.consequent);
  const change = stmt?.expression;
  const { test } = branch;
  if (test.type !== "BinaryExpression" || test.operator !== ">" ||
      !identifier(test.left, id.name) || stmt?.type !== "ExpressionStatement" ||
      change.type !== "AssignmentExpression" || change.operator !== "=" ||
      !identifier(change.left, id.name)) return;
  const request = binding(inputs, init, "pageSize");
  const provider = binding(inputs, test.right, "maxPageSize");
  if (request && provider && request !== provider &&
      binding(inputs, change.right, "maxPageSize") === provider)
    return { kind: "cap", request, provider };
}

function consumerOf(file, source) {
  const { program } = parse(source, { sourceType: "module" });
  if (![3, 5].includes(program.body.length) || program.directives.length) return;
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
  if (program.body.length === 5)
    return assignedCap(inputs, out, program.body[3], program.body[4]);
  const field = (node, key) => binding(inputs, node, key);
  if (out.type === "IfStatement" && !out.alternate) {
    const { test, consequent } = out;
    if (onlyStatement(consequent)?.type !== "ThrowStatement" ||
        test.type !== "LogicalExpression" || test.operator !== "&&") return;
    // The service comparison must use the very same two bindings as the
    // limit comparison. Do not generalize an equality in another branch.
    const { left: match, right: limit } = test;
    if (match.type !== "BinaryExpression" || match.operator !== "===" ||
        limit.type !== "BinaryExpression" || limit.operator !== ">") return;
    const request = field(limit.left, "pageSize");
    const provider = field(limit.right, "maxPageSize");
    const services = new Set([field(match.left, "service"), field(match.right, "service")]);
    if (request && provider && request !== provider &&
        services.has(request) && services.has(provider))
      return { kind: "same-service", request, provider };
    return;
  }
  let call = out.declaration;
  if (out.type === "ExportNamedDeclaration") {
    if (call?.kind !== "const" || call.declarations.length !== 1) return;
    const { id, init } = call.declarations[0];
    if (id.type !== "Identifier" || id.name === "Math") return;
    call = init;
  } else if (out.type !== "ExportDefaultDeclaration") return;
  if (call?.type === "ConditionalExpression") {
    const { test, consequent, alternate } = call;
    if (test.type !== "BinaryExpression" || test.operator !== ">") return;
    const request = field(test.left, "pageSize");
    const provider = field(test.right, "maxPageSize");
    if (request && provider && request !== provider &&
        field(consequent, "maxPageSize") === provider &&
        field(alternate, "pageSize") === request)
      return { kind: "cap", request, provider };
    return;
  }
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
  if (request && provider && request !== provider) return { kind: "cap", request, provider };
}

export function paginationConsumer(refs, { tree, read }) {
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
    return consumerOf(file, source);
  } catch {
    // Inconclusive evidence must leave the ordinary warning in place.
  }
}

// Trust only a single unchanged consumer that binds both exact JSON inputs.
import { posix as path } from "node:path";
import { parseData } from "./data.mjs";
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

// Resolve only canonical relative paths inside the tree. The additional
// module may only forward two default JSON exports without evaluating code.
function destination(file, stmt, json) {
  const spec = stmt.source?.value;
  if (!spec || !/^\.\.?\/[a-zA-Z0-9_./-]+$/.test(spec) ||
      !(json ? /\.json$/ : /\.m?js$/).test(spec)) return;
  const dest = path.join(path.dirname(file), spec);
  if (dest.startsWith("../") ||
      path.relative(path.dirname(file), dest) !== spec.replace(/^\.\//, "")) return;
  const attrs = stmt.attributes ?? [];
  if (attrs.length && (!json || attrs.length !== 1 || attrs[0].key.name !== "type" ||
      attrs[0].value.value !== "json")) return;
  return dest;
}

function forwarded(file, program) {
  if (program.body.length !== 2 || program.directives.length) return;
  const exports = new Map();
  for (const stmt of program.body) {
    if (stmt.type !== "ExportNamedDeclaration" || stmt.specifiers.length !== 1) return;
    const item = stmt.specifiers[0];
    if (item.type !== "ExportSpecifier" || !identifier(item.local, "default") ||
        item.exported.type !== "Identifier") return;
    const dest = destination(file, stmt, true);
    if (!dest) return;
    exports.set(item.exported.name, dest);
  }
  if (exports.size === 2) return { file, exports };
}

function consumerOf(file, program, bridge) {
  if (program.directives.length) return;
  const count = bridge ? 1 : 2;
  const body = program.body.slice(count);
  if (![1, 3].includes(body.length)) return;
  const inputs = new Map();
  for (const stmt of program.body.slice(0, count)) {
    if (stmt.type !== "ImportDeclaration" || stmt.specifiers.length !== (bridge ? 2 : 1)) return;
    const dest = destination(file, stmt, !bridge);
    if (!dest || (bridge && dest !== bridge.file)) return;
    for (const item of stmt.specifiers) {
      if (item.local.name === "Math") return;
      if (bridge) {
        if (item.type !== "ImportSpecifier" || item.imported.type !== "Identifier") return;
        const input = bridge.exports.get(item.imported.name);
        if (!input) return;
        inputs.set(item.local.name, input);
      } else {
        if (item.type !== "ImportDefaultSpecifier") return;
        inputs.set(item.local.name, dest);
      }
    }
  }
  const [out] = body;
  if (body.length === 3) return assignedCap(inputs, ...body);
  const field = (node, key) => binding(inputs, node, key);
  if (out.type === "IfStatement" && !out.alternate) {
    const { test, consequent } = out;
    if (onlyStatement(consequent)?.type !== "ThrowStatement") return;
    if (test.type === "BinaryExpression" && test.operator === ">") {
      const request = field(test.left, "pageSize");
      const provider = field(test.right, "maxPageSize");
      if (request && provider && request !== provider)
        return { kind: "reject", file, request, provider,
          left: test.left.object.name + ".pageSize",
          right: test.right.object.name + ".maxPageSize" };
      return;
    }
    if (test.type !== "LogicalExpression" || test.operator !== "&&") return;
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
  let modules;
  for (const ref of refs) {
    const entries = tree(ref);
    if (entries.size > 256) return;
    const current = new Map();
    for (const [name, entry] of entries) {
      if (!entry.mode.startsWith("100")) return;
      if (/\.(?:md|json)$/.test(name)) continue;
      if (current.size === 2 || !/\.m?js$/.test(name)) return;
      if (modules && modules.get(name) !== entry.id) return;
      current.set(name, entry.id);
    }
    if (!current.size || (modules && current.size !== modules.size)) return;
    modules = current;
  }
  try {
    const programs = new Map();
    for (const file of modules.keys()) {
      const source = read.optional(refs[0], file);
      if (!source || source.length > 8192) return;
      programs.set(file, parse(source, { sourceType: "module" }).program);
    }
    const [[file, program], second] = programs;
    if (!second) return consumerOf(file, program);
    const bridge = forwarded(file, program) ?? forwarded(...second);
    if (bridge) {
      const caller = bridge.file === file ? second[0] : file;
      return consumerOf(caller, programs.get(caller), bridge);
    }
  } catch {
    // Inconclusive evidence must leave the ordinary warning in place.
  }
}

// Reuse a complete, numeric discovery comparison for the identical guard.
// Never convert unknown operands to passes or emit the same violation twice.
export function paginationGuard(consumer, suggestions, file, rule, refs, read) {
  if (consumer?.kind !== "reject" || consumer.file !== file ||
      rule.kind !== "guard" || rule.op !== "<=" ||
      rule.left !== consumer.left || rule.right !== consumer.right) return;
  const pair = suggestions.find(({ op, left, right, unverified }) =>
    !unverified && op === "lte" && left.file === consumer.request &&
    left.pointer === "/pageSize" && right.file === consumer.provider &&
    right.pointer === "/maxPageSize");
  if (!pair) return;
  const states = {};
  for (const [name, ref] of Object.entries(refs)) {
    try {
      const load = (path) => parseData(path, read(ref, path));
      const size = load(consumer.request)?.pageSize;
      const max = load(consumer.provider)?.maxPageSize;
      if (!Number.isFinite(size) || !Number.isFinite(max)) return;
      if (pair.states[name] !== (size <= max ? "pass" : "mismatch")) return;
      states[name] = size <= max ? "pass" : "fail";
    } catch {
      return;
    }
  }
  return states;
}

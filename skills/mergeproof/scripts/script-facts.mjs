// Extract only identifiers, shapes and literal contract names. Never retain
// configuration values, request bodies, or the source AST in the report.
const str = (n) => (n?.type === "StringLiteral" ? n.value : undefined);
const key = (n) => !n.computed && (n.key?.name ?? str(n.key));
const prop = (n, k) => n?.properties?.find((p) => key(p) === k)?.value;
function type(n) {
  if (!n) return;
  if (n.type === "TSTypeReference") return n.typeName.name;
  if (n.type === "TSArrayType") return (type(n.elementType) ?? "?") + "[]";
  return {
    TSNumberKeyword: "number",
    TSStringKeyword: "string",
    TSBooleanKeyword: "boolean",
    StringLiteral: "string",
    NumericLiteral: "number",
    BooleanLiteral: "boolean",
    ArrayExpression: "array",
    ObjectExpression: "object",
  }[n.type];
}
function shape(n) {
  if (
    !["ObjectExpression", "ObjectPattern"].includes(n?.type) ||
    !n.properties.every(key)
  )
    return;
  return n.properties.map((p) => [key(p), { type: type(p.value) }]);
}
export function scriptFacts(tree, walk, symbol, unwrap) {
  const facts = [],
    imports = new Map(),
    typed = new Map();
  const add = (node, kind, name, extra = {}) => {
    if (name && facts.length < 5001)
      facts.push({ kind, name, line: node.loc.start.line, ...extra });
  };
  for (const s of tree.body) {
    if (s.type === "ImportDeclaration" && s.source.value.startsWith("."))
      for (const spec of s.specifiers)
        if (spec.imported?.name)
          imports.set(spec.local.name, {
            module: s.source.value,
            name: spec.imported.name,
          });
    const n = s.declaration ?? s;
    if (
      n.type === "TSInterfaceDeclaration" ||
      (n.type === "TSTypeAliasDeclaration" &&
        n.typeAnnotation.type === "TSTypeLiteral")
    ) {
      const members = n.body?.body ?? n.typeAnnotation.members;
      const fields = members
        .filter((p) => p.type === "TSPropertySignature" && key(p))
        .map((p) => [
          key(p),
          {
            type: type(p.typeAnnotation?.typeAnnotation),
            optional: !!p.optional,
          },
        ]);
      add(n, "interface", n.id.name, {
        define: true,
        fields,
        closed: !n.extends?.length && members.length === fields.length,
      });
    }
    if (n.type === "TSEnumDeclaration") {
      let next = 0;
      const fields = (n.members ?? n.body.members).map((m) => {
        const value = m.initializer ? m.initializer.value : next;
        next = Number.isInteger(value) ? value + 1 : undefined;
        return [m.id.name ?? m.id.value, { value }];
      });
      add(n, "ts-enum", n.id.name, { define: true, fields });
    }
  }
  function interfaceUse(n, name, extra) {
    const ref = imports.get(name) ?? { name };
    add(n, "interface", ref.name, { ...ref, ...extra });
  }
  walk(tree, (n) => {
    if (
      n.type === "Identifier" &&
      n.typeAnnotation?.typeAnnotation.type === "TSTypeReference"
    ) {
      const name = type(n.typeAnnotation.typeAnnotation);
      if (name) typed.set(n.name, name);
    }
    if (n.type === "TSTypeReference" && n.typeName.name)
      interfaceUse(n, n.typeName.name);
    if (n.type === "VariableDeclarator" || n.type === "TSSatisfiesExpression") {
      const t = n.id?.typeAnnotation?.typeAnnotation ?? n.typeAnnotation;
      const write = shape(n.init ?? n.expression);
      if (t?.type === "TSTypeReference" && write)
        interfaceUse(n, type(t), { write });
    }
    if (n.type === "MemberExpression") {
      const field = n.computed ? str(n.property) : n.property.name;
      const obj = symbol(n.object);
      if (obj === "process.env" || obj === "import.meta.env")
        add(n, "env", field);
      if (field && typed.has(obj))
        interfaceUse(n, typed.get(obj), { read: [field] });
      if (field && imports.has(obj)) {
        const ref = imports.get(obj);
        add(n, "ts-enum", ref.name, { ...ref, read: [field] });
      }
    }
    if (n.type !== "CallExpression") return;
    const callee = symbol(n.callee),
      [a, b] = n.arguments;
    if (!callee) return;
    if (imports.has(callee)) {
      const ref = imports.get(callee);
      add(n, "function", ref.name, ref);
    }
    const path = str(a);
    if (
      callee === "fetch" ||
      /^axios\.(get|post|put|patch|delete|head)$/.test(callee)
    ) {
      const verb = prop(b, "method");
      const method =
        callee === "fetch" ? (verb ? str(verb) : "GET") : callee.split(".")[1];
      if (!method || !path?.startsWith("/") || path.startsWith("//")) return;
      const name = method.toUpperCase() + " " + path.split(/[?#]/)[0];
      add(n, "rest", name);
      const expected = type(n.typeParameters?.params?.[0]);
      const ref = imports.get(expected);
      add(n, "openapi", name, { expected: ref?.name ?? expected });
      const body = prop(b, "body");
      const write = shape(
        callee === "fetch"
          ? symbol(body?.callee) === "JSON.stringify"
            ? body.arguments[0]
            : null
          : b,
      );
      if (write && ["POST", "PATCH", "PUT"].includes(method.toUpperCase()))
        add(n, "openapi-input", name, { write });
    }
    if (/\.(emit|publish)$/.test(callee) && path)
      add(n, "event", path, { define: true, fields: shape(b) });
    if (/\.(on|subscribe|once)$/.test(callee) && path) {
      const arg = b?.params?.[0],
        read = new Set(shape(arg)?.map(([k]) => k));
      if (arg?.name)
        walk(b.body, (v) => {
          if (
            v.type === "MemberExpression" &&
            !v.computed &&
            v.object.name === arg.name
          )
            read.add(v.property.name);
        });
      add(n, "event", path, { read: [...read] });
    }
    const prisma =
      /^prisma\.(\w+)\.(?:findUnique|findFirst|findMany|update|delete|create)$/.exec(
        callee,
      );
    if (prisma) {
      const selected = prop(a, "select")
        ?.properties?.filter((p) => key(p) && p.value?.value === true)
        .map(key);
      add(n, "prisma", prisma[1], { read: selected });
    }
    if (/\.(query|execute)$/.test(callee) && path) add(n, "sql-query", path);
    if (
      /\.make(?:Unary|ClientStream|ServerStream|BidiStream)Request$/.test(
        callee,
      ) &&
      path?.startsWith("/")
    )
      add(n, "grpc", path);
  });
  return facts;
}

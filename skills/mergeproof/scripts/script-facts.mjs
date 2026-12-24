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
    rootBindings = new Map();
  const add = (node, kind, name, extra = {}) => {
    if (name && facts.length < 5001)
      facts.push({ kind, name, line: node.loc.start.line, ...extra });
  };
  let typed = rootBindings;
  let requires = new Map();
  const localRequire = n => {
    if (n?.type !== "CallExpression" || n.callee.name !== "require" ||
        n.arguments.length !== 1) return;
    const mod = str(n.arguments[0]);
    if (mod && /^(?:\.{1,2})(?:\/|$)/.test(mod)) return mod;
  };
  // Only top-level assignments declare CommonJS properties. Do not run modules.
  const exported = new Map();
  let alias = true;
  for (const s of tree.body) {
    if (s.type !== "ExpressionStatement") continue;
    const expr = s.expression;
    if (expr.type !== "AssignmentExpression" || expr.operator !== "=") continue;
    const target = symbol(expr.left);
    const paired = target === "exports" && expr.right.type === "AssignmentExpression" &&
      expr.right.operator === "=" && symbol(expr.right.left) === "module.exports";
    if (target === "module.exports" || paired) {
      exported.clear();
      alias = paired;
      const value = paired ? expr.right.right : expr.right;
      if (value.type === "ObjectExpression")
        for (const prop of value.properties) if (key(prop)) exported.set(key(prop), prop);
    } else if (target === "exports") alias = false;
    else if (target && (alias || target.startsWith("module."))) {
      const match = /^(?:module\.)?exports\.([\w$]+)$/.exec(target);
      if (match) exported.set(match[1],expr);
    }
  }
  for (const [name,node] of exported)
    add(node,"commonjs",name,{define:true});
  for (const s of tree.body) {
    if (s.type === "ImportDeclaration" && s.source.value.startsWith("."))
      for (const spec of s.specifiers)
        if (spec.imported?.name)
          imports.set(spec.local.name, {
            module: s.source.value,
            name: spec.imported.name,
          });
    const n = s.declaration ?? s;
    if (s.type === "ExportNamedDeclaration") {
      const ids =
        n.type === "FunctionDeclaration"
          ? [n.id]
          : n.type === "VariableDeclaration"
            ? n.declarations.map((d) => d.id)
            : [];
      for (const id of ids)
        if (/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(id?.name))
          add(n, "http-export", id.name);
    }
    if (
      n.type === "TSInterfaceDeclaration" ||
      (n.type === "TSTypeAliasDeclaration" &&
        n.typeAnnotation.type === "TSTypeLiteral")
    ) {
      const members = n.body?.body ?? n.typeAnnotation.members;
      const fields = members
        .filter(
          (p) =>
            ["TSPropertySignature", "TSMethodSignature"].includes(p.type) &&
            key(p),
        )
        .map((p) => [
          key(p),
          {
            type:
              p.type === "TSMethodSignature"
                ? "method"
                : type(p.typeAnnotation?.typeAnnotation),
            optional: !!p.optional,
          },
        ]);
      add(n, "interface", n.id.name, {
        define: true,
        fields,
        bases: n.extends?.map((b) => {
          const operation = b.expression.name;
          let name = operation,
            omit = [];
          if (operation === "Omit") {
            const [target, excluded] =
              (b.typeParameters ?? b.typeArguments)?.params ?? [];
            name = target?.typeName?.name;
            omit = (excluded?.types ?? [excluded]).map((k) => str(k?.literal));
            if (omit.some((k) => !k)) return {};
          }
          return { ...(imports.get(name) ?? { name }), omit };
        }),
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
  function bind(id) {
    if (!id) return;
    if (id.type === "Identifier") {
      requires.delete(id.name);
      const t = id.typeAnnotation?.typeAnnotation;
      if (t?.type === "TSTypeReference" && t.typeName.name)
        typed.set(id.name, t.typeName.name);
      else typed.delete(id.name);
    } else if (id.type === "AssignmentPattern") bind(id.left);
    else if (id.type === "RestElement") bind(id.argument);
    else if (id.type === "ObjectPattern")
      for (const p of id.properties) bind(p.value ?? p.argument);
    else if (id.type === "ArrayPattern") for (const p of id.elements) bind(p);
  }
  walk(tree, (n) => {
    // An annotation on a signature is not a binding in the enclosing scope.
    if (
      [
        "FunctionDeclaration",
        "FunctionExpression",
        "ArrowFunctionExpression",
        "ObjectMethod",
        "ClassMethod",
        "ClassPrivateMethod",
        "BlockStatement",
        "CatchClause",
        "ForStatement",
        "ForInStatement",
        "ForOfStatement",
      ].includes(n.type)
    ) {
      const outer = requires;
      requires = new Map(outer);
      const parent = typed;
      typed = new Map(parent);
      for (const p of n.params ?? []) bind(p);
      if (n.param) bind(n.param);
      if (n.type === "BlockStatement")
        for (const item of n.body)
          if (item.type === "VariableDeclaration")
            for (const decl of item.declarations) bind(decl.id);
      return () => {
        typed = parent;
        requires = outer;
      };
    }
    if (n.type === "VariableDeclarator") {
      bind(n.id);
      const mod = localRequire(n.init);
      if (mod && n.id.type === "Identifier") requires.set(n.id.name, mod);
      if (mod && n.id.type === "ObjectPattern")
        for (const p of n.id.properties)
          if (key(p)) add(p,"commonjs",key(p),{module:mod});
    }
    if (n.type === "AssignmentExpression") requires.delete(n.left.name);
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
      const mod = requires.get(obj) ?? localRequire(n.object);
      if (mod && field) add(n,"commonjs",field,{module:mod});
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
    const literal =
      path ??
      (a?.type === "TemplateLiteral" && a.expressions.length === 0
        ? a.quasis[0].value.cooked
        : undefined);
    if (
      literal &&
      (/\.(query|execute)$/.test(callee) ||
        (/\.exec$/.test(callee) && /^\s*create\s+table\b/i.test(literal)))
    )
      add(n, "sql-query", literal, {
        receiver: callee.slice(0, callee.lastIndexOf(".")),
      });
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

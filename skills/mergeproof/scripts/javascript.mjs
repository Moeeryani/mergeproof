import { describe, getter, mathMethod, numericExpression } from "./numeric.mjs";
import { scriptFacts } from "./script-facts.mjs";
import { expressRoutes } from "./routes.mjs";
// Pure AST extraction. No imports or project configuration are evaluated.
import { parse } from "./vendor/babel.mjs";
const functions = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);
const unwrap = (n) =>
  [
    "TSAsExpression",
    "TSNonNullExpression",
    "AwaitExpression",
    "TSSatisfiesExpression",
  ].includes(n?.type)
    ? unwrap(n.expression ?? n.argument)
    : n;
function walk(n, fn) {
  if (!n || typeof n !== "object") return;
  const after = fn(n);
  if (after === false) return;
  for (const [k, v] of Object.entries(n)) {
    if (
      [
        "loc",
        "tokens",
        "errors",
        "comments",
        "extra",
        "leadingComments",
        "trailingComments",
      ].includes(k)
    )
      continue;
    if (Array.isArray(v)) for (const item of v) walk(item, fn);
    else if (v?.type) walk(v, fn);
  }
  if (typeof after === "function") after();
}
function symbol(n) {
  n = unwrap(n);
  if (n?.type === "Identifier") return n.name;
  if (n?.type === "MetaProperty") return n.meta.name + "." + n.property.name;
  if (n?.type === "MemberExpression" && !n.computed) {
    const parent = symbol(n.object);
    if (parent) return parent + "." + n.property.name;
  }
}
function shape(n) {
  n = unwrap(n);
  if (
    n?.type !== "ObjectExpression" ||
    n.properties.some((p) => p.computed || p.type === "SpreadElement")
  )
    return null;
  return n.properties
    .map((p) => p.key.name ?? p.key.value)
    .filter((x) => typeof x === "string");
}
function contract(n) {
  const results = [];
  if (n.body.type === "BlockStatement")
    walk(n.body, (x) => {
      if (functions.has(x.type)) return false;
      if (x.type === "ReturnStatement") results.push(shape(x.argument));
    });
  else results.push(shape(n.body));
  const required = n.params.reduce(
    (m, p, i) =>
      p.optional || ["AssignmentPattern", "RestElement"].includes(p.type)
        ? m
        : i + 1,
    0,
  );
  return {
    required,
    keys: results.length === 1 ? results[0] : null,
    line: n.loc.start.line,
  };
}
const inverse = {
  "<": ">=",
  ">": "<=",
  ">=": "<",
  "<=": ">",
  "!==": "===",
  "===": "!==",
};
export function javascript(file, source, impact = false) {
  const ts = /\.[cm]?tsx?$/.test(file);
  const declaration = /\.d\.[cm]?ts$/.test(file);
  const parsed = parse(source, {
    allowReturnOutsideFunction:
      /\.cjs$/.test(file) ||
      (/\.js$/.test(file) && /^#!.*\bnode\b/.test(source)),
    errorRecovery: declaration || file.endsWith(".tsx"),
    sourceType: "unambiguous",
    attachComment: false,
    plugins: [
      "decorators-legacy",
      ...(ts ? [["typescript", { dts: declaration }]] : []),
      ...(!ts || file.endsWith("x") ? ["jsx"] : []),
    ],
  });
  const diagnostics = parsed.errors.map((e) => ({
    code: e.reasonCode,
    line: e.loc.line,
  }));
  for (const e of parsed.errors) {
    if (declaration && e.reasonCode === "VarRedeclaration") continue;
    if (
      file.endsWith(".tsx") &&
      e.reasonCode === "InvalidLhs" &&
      /^[\w$.]+<[^<>\n]+>\s*=/.test(source.slice(e.pos))
    )
      continue;
    throw e;
  }
  const tree = parsed.program;
  const record = () => Object.create(null);
  const bindings = record(),
    defs = record(),
    values = record(),
    getters = record(),
    constants = record(),
    calls = [],
    rules = [],
    exports = record(),
    forward = record();
  const callOf = (n) =>
    unwrap(n)?.type === "CallExpression" ? unwrap(n) : null;
  function literal(name, v) {
    v = unwrap(v);
    if (["NumericLiteral", "StringLiteral", "BooleanLiteral"].includes(v?.type))
      values[name] = v.value;
    if (
      v?.type === "UnaryExpression" && v.operator === "-" &&
      v.argument.type === "NumericLiteral"
    )
      values[name] = -v.argument.value;
    if (v?.type === "ObjectExpression")
      for (const p of v.properties)
        if (!p.computed && p.key?.name)
          literal(name + "." + p.key.name, p.value);
  }
  for (const stmt of tree.body) {
    const n = stmt.declaration ?? stmt;
    if (n.type === "ImportDeclaration" && n.importKind !== "type") {
      for (const spec of n.specifiers)
        if (spec.importKind !== "type")
          bindings[spec.local.name] = [
            n.source.value,
            spec.imported?.name ??
              (spec.type === "ImportNamespaceSpecifier" ? "*" : "default"),
          ];
    }
    if (stmt.type === "ExportNamedDeclaration")
      for (const spec of stmt.specifiers ?? []) {
        if (stmt.source)
          forward[spec.exported.name] = [stmt.source.value, spec.local?.name];
        else exports[spec.exported.name] = spec.local?.name;
      }
    const expose = (name) => {
      if (stmt.type === "ExportNamedDeclaration") exports[name] = name;
      if (stmt.type === "ExportDefaultDeclaration") exports.default = name;
    };
    if (n.type === "FunctionDeclaration") {
      const key = n.id?.name ?? "default";
      defs[key] = contract(n);
      expose(key);
    }
    if (n.type === "VariableDeclaration")
      for (const d of n.declarations) {
        const key = d.id.name,
          v = unwrap(d.init);
        if (key) {
          if (functions.has(v?.type)) {
            defs[key] = contract(v);
            if (n.kind === "const" && d.init === v) getters[key] = getter(v);
          }
          if (n.kind === "const") {
            literal(key, v);
            if (!Object.hasOwn(values, key) && !functions.has(v?.type)) {
              const expr = numericExpression(d.init);
              if (expr) constants[key] = expr;
            }
          }
          expose(key);
        }
        if (
          symbol(v?.callee) === "require" &&
          v.arguments[0]?.type === "StringLiteral"
        ) {
          const mod = v.arguments[0].value;
          if (key) bindings[key] = [mod, "*"];
          for (const p of d.id.properties ?? [])
            if (p.value?.name) bindings[p.value.name] = [mod, p.key.name];
        }
      }
    if (stmt.type === "ExportDefaultDeclaration" && n.type === "Identifier")
      exports.default = n.name;
    const assign = n.expression;
    if (assign?.type === "AssignmentExpression") {
      const key = symbol(assign.left);
      if (
        key === "module.exports" &&
        assign.right.type === "ObjectExpression"
      ) {
        for (const prop of assign.right.properties)
          if (prop.value?.type === "Identifier")
            exports[prop.key.name] = prop.value.name;
      } else if (
        key?.startsWith("exports.") ||
        key?.startsWith("module.exports.")
      ) {
        const name = key.split(".").at(-1);
        if (functions.has(assign.right.type))
          defs[name] = contract(assign.right);
        exports[name] = assign.right.name ?? name;
      }
    }
  }
  // Only trust direct Math calls. A binding, alias or write anywhere
  // in the module invalidates the built-in assumption conservatively.
  let standardMath = !Object.hasOwn(defs, "Math");
  const mathUses = new WeakSet();
  // Include parameter initializers and computed keys skipped by scope visits.
  walk(tree, (n) => {
    if (n.type === "CallExpression" && n.callee.type === "MemberExpression" &&
        !n.callee.computed && mathMethod(n.callee.property.name))
      mathUses.add(n.callee.object);
    if ((n.type === "Identifier" && n.name === "Math" && !mathUses.has(n)) ||
        (n.type === "StringLiteral" && n.value === "Math"))
      standardMath = false;
  });
  function visit(scope, outer = new Set()) {
    let hidden = new Set(outer);
    const aliases = record();
    const nested = (n) =>
      functions.has(n.type) ||
      ["ClassMethod", "ObjectMethod", "ClassPrivateMethod"].includes(n.type);
    function hide(p) {
      if (!p) return;
      if (p.type === "Identifier") hidden.add(p.name);
      if (p.type === "AssignmentPattern") hide(p.left);
      if (p.type === "RestElement") hide(p.argument);
      if (p.type === "ArrayPattern") p.elements.forEach(hide);
      if (p.type === "ObjectPattern")
        for (const prop of p.properties) hide(prop.value ?? prop.argument);
    }
    if (scope !== tree) {
      for (const param of scope.params ?? []) hide(param);
      hide(scope.id);
      walk(scope.body, (n) => {
        if (nested(n)) {
          if (n.type === "FunctionDeclaration") hide(n.id);
          return false;
        }
        if (n.type === "VariableDeclarator") hide(n.id);
      });
    }
    // A lexical binding in a block, loop or catch also shadows a module
    // getter. Restore the outer scope before processing sibling statements.
    function enter(n) {
      let declarations;
      if (n.type === "BlockStatement" || n.type === "StaticBlock")
        declarations = n.body;
      else if (n.type === "SwitchStatement")
        declarations = n.cases.flatMap((c) => c.consequent);
      else if (n.type === "CatchClause") declarations = [];
      else if (n.type === "ForStatement") declarations = [n.init];
      else if (["ForOfStatement", "ForInStatement"].includes(n.type))
        declarations = [n.left];
      else return;
      const previous = hidden;
      hidden = new Set(previous);
      if (n.type === "CatchClause") hide(n.param);
      for (const decl of declarations) {
        if (decl?.type === "VariableDeclaration")
          for (const d of decl.declarations) hide(d.id);
        if (["FunctionDeclaration", "ClassDeclaration"].includes(decl?.type))
          hide(decl.id);
      }
      return () => { hidden = previous; };
    }
    const shadowed = (name) => hidden.has(name?.split(".")[0]);
    function addCall(call, member, line) {
      const name = symbol(call.callee);
      if (
        !name ||
        shadowed(name) ||
        call.arguments.some((x) => x.type === "SpreadElement")
      )
        return;
      calls.push({ name, argc: call.arguments.length, member, line });
    }
    function rule(n, negate, kind) {
      if (n?.type !== "BinaryExpression" || !Object.hasOwn(inverse, n.operator))
        return;
      const terms = {};
      function operand(expr, side) {
        if (kind === "guard" && expr.type === "CallExpression") {
          const name = symbol(expr.callee);
          const local = expr.callee.type === "Identifier" && Object.hasOwn(getters, name);
          if (!local && !(name?.startsWith("Math.") && mathMethod(name.slice(5)))) return;
          const term = numericExpression(expr, shadowed);
          // Keep shadowed calls visible without binding them to the outer
          // variable or confusing them with a sibling check on another line.
          if (!term) return name + "(?)";
          terms[side] = term;
          return describe(term);
        }
        // Restrict new inline expressions to known module bindings. A local
        // loop counter or an arbitrary method is not a module contract.
        if (kind === "guard" && ["BinaryExpression", "ConditionalExpression",
          "UnaryExpression", "TSAsExpression", "TSSatisfiesExpression"].includes(expr.type)) {
          let bound = false;
          const term = numericExpression(expr, (key) => {
            if (shadowed(key)) return true;
            if (key === "Math") return false;
            if (![values, constants, bindings, getters].some((m) => Object.hasOwn(m, key)))
              return true;
            bound = true;
            return false;
          });
          if (term && bound) {
            terms[side] = term;
            return describe(term);
          }
        }
        const name = symbol(expr);
        return shadowed(name) ? undefined : name;
      }
      let left = operand(n.left, "left"), right = operand(n.right, "right");
      // Literal bounds are useful for a recognized expression. Avoid turning
      // ordinary comparisons between unrelated literals into module rules.
      function literalBound(expr, side) {
        if (expr.type !== "NumericLiteral" || !Number.isFinite(expr.value)) return;
        terms[side] = { value: expr.value };
        return describe(terms[side]);
      }
      if (terms.left && !right) right = literalBound(n.right, "right");
      if (terms.right && !left) left = literalBound(n.left, "left");
      if (!left || !right) return;
      rules.push({
        ...(Object.keys(terms).length ? { terms } : {}),
        left,
        right,
        op: negate ? inverse[n.operator] : n.operator,
        kind,
        line: n.loc.start.line,
      });
    }
    walk(scope === tree ? tree : scope.body, (n) => {
      if (nested(n)) {
        visit(n, hidden);
        return false;
      }
      const line = n.loc?.start.line;
      if (
        n.type === "IfStatement" &&
        (n.consequent.type === "ThrowStatement" ||
          n.consequent.body?.[0]?.type === "ThrowStatement")
      )
        rule(n.test, true, "guard");
      if (n.type === "CallExpression") {
        if (["assert", "assert.ok"].includes(symbol(n.callee)))
          rule(n.arguments[0], false, "assertion");
        addCall(n, null, line);
      }
      if (n.type === "VariableDeclarator" && callOf(n.init)) {
        if (n.id.name) aliases[n.id.name] = callOf(n.init);
        for (const p of n.id.properties ?? [])
          if (p.key?.name) addCall(callOf(n.init), p.key.name, line);
      }
      if (n.type === "MemberExpression" && !n.computed) {
        const call = callOf(n.object) ?? aliases[symbol(n.object)];
        if (call) addCall(call, n.property.name, line);
      }
      return enter(n);
    });
  }
  visit(tree);
  return {
    diagnostics,
    routes: expressRoutes(tree),
    ...(impact ? { facts: scriptFacts(tree, walk, symbol, unwrap) } : {}),
    bindings,
    defs,
    exports,
    forward,
    calls,
    values,
    getters,
    constants,
    standardMath,
    rules,
  };
}

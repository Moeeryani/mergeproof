// A small expression language for static numeric guards. Descriptors contain
// data only and must survive a JSON cache round trip.
const arithmetic = {
  "+": (x, y) => x + y,
  "-": (x, y) => x - y,
  "*": (x, y) => x * y,
  "/": (x, y) => x / y,
  "%": (x, y) => x % y,
};
const unaryMath = {
  abs: Math.abs, ceil: Math.ceil, floor: Math.floor,
  round: Math.round, trunc: Math.trunc,
};
export const mathMethod = (name) =>
  name === "min" || name === "max" || Object.hasOwn(unaryMath, name);
const comparisons = {
  "<": (x, y) => x < y,
  "<=": (x, y) => x <= y,
  ">": (x, y) => x > y,
  ">=": (x, y) => x >= y,
};
export function numericExpression(node, hidden = () => false) {
  let remaining = 48;
  function read(n, depth) {
    if (!n || --remaining < 0 || depth > 10) return null;
    const child = (v) => read(v, depth + 1);
    if (["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"].includes(n.type))
      return child(n.expression);
    if (n.type === "Identifier")
      return hidden(n.name) ? null : { name: n.name };
    if (n.type === "NumericLiteral" && Number.isFinite(n.value))
      return { value: n.value };
    if (n.type === "UnaryExpression" && ["+", "-"].includes(n.operator)) {
      const x = child(n.argument);
      return x && { unary: n.operator, x };
    }
    if (n.type === "BinaryExpression" && Object.hasOwn(arithmetic, n.operator)) {
      const x = child(n.left), y = child(n.right);
      return x && y && { op: n.operator, x, y };
    }
    if (n.type === "ConditionalExpression" && n.test.type === "BinaryExpression" &&
        Object.hasOwn(comparisons, n.test.operator)) {
      const x = child(n.test.left), y = child(n.test.right);
      const yes = child(n.consequent), no = child(n.alternate);
      return x && y && yes && no && { op: n.test.operator, x, y, yes, no };
    }
    if (n.type !== "CallExpression") return null;
    const c = n.callee;
    if (c.type === "MemberExpression" && !c.computed &&
        c.object.type === "Identifier" && c.object.name === "Math" &&
        !hidden("Math") && mathMethod(c.property.name)) {
      if (Object.hasOwn(unaryMath, c.property.name)) {
        if (n.arguments.length !== 1) return null;
        const x = child(n.arguments[0]);
        return x && { unary: c.property.name, x };
      }
      if (n.arguments.length !== 2) return null;
      const x = child(n.arguments[0]), y = child(n.arguments[1]);
      return x && y && { op: c.property.name, x, y };
    }
    if (c.type === "Identifier" && !hidden(c.name) && n.arguments.length <= 1) {
      if (!n.arguments.length) return { call: c.name };
      const arg = child(n.arguments[0]);
      return arg && { call: c.name, arg };
    }
    return null;
  }
  return read(node, 0);
}

// Use the complete bounded expression when matching a rule across refs.
// Similar-looking nested operands must not borrow another guard's history.
export function describe(term) {
  if (term.name) return term.name;
  if (term.call) return term.call + "(" + (term.arg ? describe(term.arg) : "") + ")";
  if (Number.isFinite(term.value)) return String(term.value);
  const x = describe(term.x);
  if (term.unary)
    return Object.hasOwn(unaryMath, term.unary)
      ? "Math." + term.unary + "(" + x + ")"
      : "(" + term.unary + x + ")";
  const y = describe(term.y);
  if (term.op === "min" || term.op === "max")
    return "Math." + term.op + "(" + x + ", " + y + ")";
  const branches = term.yes ? " ? " + describe(term.yes) + " : " + describe(term.no) : "";
  return "(" + x + " " + term.op + " " + y + branches + ")";
}

export function getter(fn) {
  if (fn.async || fn.generator || fn.id || fn.params.length > 1) return null;
  const param = fn.params[0];
  if (param && (param.type !== "Identifier" || param.name === "Math")) return null;
  let expr = fn.body;
  if (expr.type === "BlockStatement") {
    if (expr.body.length !== 1 || expr.body[0].type !== "ReturnStatement")
      return null;
    expr = expr.body[0].argument;
  }
  const body = numericExpression(expr);
  return body && { body, param: param?.name ?? null };
}

// Each resolution starts at the definition's own file and in one Git tree.
// Bound total work as well as depth for cycles and branching aliases.
export function numericValue(term, file, link, model) {
  let remaining = 128;
  function read(n, f, param, argument, depth) {
    if (!n || --remaining < 0 || depth > 20) return;
    const child = (v) => read(v, f, param, argument, depth + 1);
    if (Number.isFinite(n.value)) return n.value;
    if (n.name || n.call) {
      if (n.name === param && param !== null) return argument;
      if (n.call && n.call === param) return;
      const dest = link(f, n.name ?? n.call);
      if (!dest) return;
      const { file: to, key, model: m } = dest;
      if (n.call) {
        if (!Object.hasOwn(m.getters ?? {}, key)) return;
        const fn = m.getters[key];
        if (!fn || !!fn.param !== !!n.arg) return;
        const arg = n.arg ? child(n.arg) : undefined;
        if (n.arg && !Number.isFinite(arg)) return;
        return read(fn.body, to, fn.param, arg, depth + 1);
      }
      if (Object.hasOwn(m.values, key) && Number.isFinite(m.values[key]))
        return m.values[key];
      if (Object.hasOwn(m.constants ?? {}, key))
        return read(m.constants[key], to, null, undefined, depth + 1);
      return;
    }
    const x = child(n.x);
    if (!Number.isFinite(x)) return;
    if (n.unary) {
      if (n.unary === "+") return x;
      if (n.unary === "-") return -x;
      if (Object.hasOwn(unaryMath, n.unary) && model(f)?.standardMath)
        return unaryMath[n.unary](x);
      return;
    }
    const y = child(n.y);
    if (!Number.isFinite(y)) return;
    if (Object.hasOwn(arithmetic, n.op)) {
      const value = arithmetic[n.op](x, y);
      if (Number.isFinite(value)) return value;
    } else if (Object.hasOwn(comparisons, n.op)) {
      return child(comparisons[n.op](x, y) ? n.yes : n.no);
    } else if (model(f)?.standardMath) {
      if (n.op === "min") return Math.min(x, y);
      if (n.op === "max") return Math.max(x, y);
    }
  }
  return read(term, file, null, undefined, 0);
}

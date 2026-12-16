// Match only registrations on an identified, file-local router instance.
function normalize(path, framework) {
  if (framework === "express")
    return path.replace(/\/:\w+(?=\/|$)/g, "/:param");
  if (framework === "flask")
    return path.replace(
      /<((?:\w+:)?)\w+>/g,
      (_, type) => "<" + (type || "string:") + "param>",
    );
  return path.replace(
    /\{\w+(:\w+)?\}/g,
    (_, type) => "{param" + (type || ":str") + "}",
  );
}
export function expressRoutes(tree) {
  const imports = new Map(),
    apps = new Set(),
    routes = [];
  function factory(n) {
    if (n?.type === "Identifier") return imports.get(n.name);
    if (
      n?.type === "CallExpression" &&
      n.callee.name === "require" &&
      n.arguments[0]?.value === "express"
    )
      return "express";
    if (
      n?.type === "MemberExpression" &&
      !n.computed &&
      n.property.name === "Router" &&
      factory(n.object) === "express"
    )
      return "Router";
  }
  for (const n of tree.body) {
    if (n.type === "ImportDeclaration" && n.source.value === "express")
      for (const spec of n.specifiers) {
        if (spec.type === "ImportDefaultSpecifier")
          imports.set(spec.local.name, "express");
        if (spec.imported?.name === "Router")
          imports.set(spec.local.name, "Router");
      }
    if (n.type === "VariableDeclaration")
      for (const { id, init } of n.declarations) {
        if (!id.name) continue;
        if (factory(init)) imports.set(id.name, factory(init));
        if (init?.type === "CallExpression" && factory(init.callee))
          apps.add(id.name);
      }
    const e = n.expression,
      c = e?.callee;
    if (
      e?.type !== "CallExpression" ||
      c?.type !== "MemberExpression" ||
      c.computed ||
      !apps.has(c.object.name) ||
      e.arguments.length < 2
    )
      continue;
    const method = c.property.name?.toUpperCase(),
      path = e.arguments[0];
    if (
      !["POST", "GET", "PUT", "DELETE", "HEAD", "OPTIONS", "PATCH"].includes(
        method,
      ) ||
      path.type !== "StringLiteral" ||
      !path.value.startsWith("/")
    )
      continue;
    routes.push({
      router: c.object.name,
      framework: "express",
      method,
      path: path.value,
      line: n.loc.start.line,
    });
  }
  return routes;
}
export function checkRoutes(report, file, models) {
  const key = (x) =>
    JSON.stringify([
      x.framework,
      x.router,
      x.method,
      normalize(x.path, x.framework),
    ]);
  const index = {};
  for (const [name, model] of Object.entries(models)) {
    const counts = new Map();
    for (const x of model?.routes ?? []) {
      const k = key(x);
      if (!counts.has(k)) counts.set(k, []);
      counts.get(k).push(x);
    }
    index[name] = counts;
  }
  for (const [k, items] of index.candidate) {
    const [first, second] = items;
    if (!second || !models.target || !models.source || !models.base) continue;
    if (
      index.base.has(k) ||
      index.source.get(k)?.length !== 1 ||
      index.target.get(k)?.length !== 1
    )
      continue;
    report.findings.push({
      rule: "route-collision",
      level: "review",
      file,
      line: second.line,
      otherLine: first.line,
      origin: "combined-only",
      confidence: "medium",
      framework: first.framework,
      states: {
        base: "absent",
        target: "one",
        source: "one",
        candidate: "duplicate",
      },
      message:
        first.framework +
        " " +
        first.method +
        " " +
        normalize(first.path, first.framework) +
        " is registered twice on " +
        first.router +
        " at lines " +
        first.line +
        " and " +
        second.line +
        ". Check dispatch order and intentional chaining.",
    });
  }
}

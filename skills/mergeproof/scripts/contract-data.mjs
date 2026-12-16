import { parse } from "./vendor/graphql.mjs";
import { apiFile } from "./schema.mjs";

export const dataFile = (f) =>
  apiFile.test(f) ||
  /(?:^|\/)\.env(?:\.[\w.-]+)?$|\.(?:graphql|gql|proto|prisma|sql)$|(?:^|[./-])schema\.(?:json|ya?ml)$/i.test(
    f,
  );

function schemaShape(schema) {
  if (!schema || !schema.properties || typeof schema.properties !== "object")
    return {};
  return {
    closed: schema.additionalProperties === false,
    fields: Object.entries(schema.properties).map(([k, s]) => [
      k,
      {
        type: s?.type,
        optional: !schema.required?.includes(k),
        choices: Array.isArray(s?.enum) ? [...s.enum].sort() : undefined,
      },
    ]),
  };
}
export function schemas(file, doc, add) {
  if (!doc) return;
  if (typeof doc !== "object" || Array.isArray(doc))
    throw Error("Invalid schema");
  if (!apiFile.test(file)) {
    add("json-schema", file, { define: true, ...schemaShape(doc) });
  }
  for (const group of ["definitions", "$defs", "components"]) {
    const defs = group === "components" ? doc.components?.schemas : doc[group];
    for (const [name, s] of Object.entries(defs ?? {}))
      add("json-schema", file + "#" + group + "/" + name, {
        define: true,
        ...schemaShape(s),
      });
  }
  if (!apiFile.test(file)) return;
  const body = (v) => v?.content?.["application/json"]?.schema ?? v?.schema;
  for (const [path, ops] of Object.entries(doc.paths ?? {})) {
    for (const [method, entry] of Object.entries(ops ?? {})) {
      if (!/^(get|post|put|patch|delete|head|options)$/i.test(method)) continue;
      const name = method.toUpperCase() + " " + path;
      const response = entry?.responses?.["200"] ?? entry?.responses?.["201"];
      add("openapi", name, { define: true, ...schemaShape(body(response)) });
      const input =
        body(entry?.requestBody) ??
        entry?.parameters?.find((p) => p.in === "body")?.schema;
      if (input)
        add("openapi-input", name, { define: true, ...schemaShape(input) });
    }
  }
}

const gqlType = (n) =>
  n.kind === "NamedType"
    ? n.name.value
    : n.kind === "ListType"
      ? "[" + gqlType(n.type) + "]"
      : gqlType(n.type) + "!";
export function graphql(text, add, operations, gap) {
  for (const d of parse(text, { maxTokens: 30000 }).definitions) {
    const name = d.name?.value,
      line = d.loc.startToken.line;
    if (d.kind === "OperationDefinition") {
      operations.push({
        node: d.selectionSet,
        root: {
          query: "Query",
          mutation: "Mutation",
          subscription: "Subscription",
        }[d.operation],
        add,
        gap,
      });
    } else if (d.kind === "EnumTypeDefinition") {
      add("graphql", name, {
        define: true,
        line,
        enum: true,
        fields: d.values.map((x) => [x.name.value, {}]),
      });
    } else if (d.fields) {
      add("graphql", name, {
        define: true,
        line,
        fields: d.fields.map((x) => [x.name.value, { type: gqlType(x.type) }]),
      });
      for (const field of d.fields) {
        const target = gqlType(field.type).replace(/[\[\]!]/g, "");
        if (!["ID", "Int", "Float", "String", "Boolean"].includes(target))
          add("graphql", target, { line: field.loc.startToken.line });
      }
    } else if (d.kind === "SchemaDefinition" || d.kind === "FragmentDefinition")
      gap("Unsupported GraphQL roots or fragments");
  }
}
export function selections({ node, root, add, gap }, resolve, depth = 0) {
  if (depth > 32) return gap("GraphQL depth limit");
  for (const field of node.selections) {
    if (field.kind !== "Field") {
      gap("Unsupported GraphQL fragment");
      continue;
    }
    const key = field.name.value;
    if (key.startsWith("__")) continue;
    add("graphql", root, { read: [key], line: field.loc.startToken.line });
    const type = resolve(root)?.fields?.get(key)?.type;
    if (field.selectionSet && type)
      selections(
        {
          node: field.selectionSet,
          root: type.replace(/[\[\]!]/g, ""),
          add,
          gap,
        },
        resolve,
        depth + 1,
      );
  }
}

const comments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (x) => x.replace(/[^\n]/g, " "));
// Matches arrive in source order. Count line breaks once per pass.
function lineCounter(text) {
  let offset = 0,
    line = 1;
  return (index) => {
    for (; offset < index; offset++) if (text[offset] === "\n") line++;
    return line;
  };
}
export function protobuf(source, add, gap) {
  const text = comments(source),
    at = lineCounter(text);
  const prefix = text.match(/\bpackage\s+([\w.]+)\s*;/)?.[1];
  const qualify = (n) =>
    n.startsWith(".")
      ? n.slice(1)
      : prefix && !n.includes(".")
        ? prefix + "." + n
        : n;
  for (const m of text.matchAll(
    /\b(message|service|enum)\s+(\w+)\s*\{([^{}]*)\}/g,
  )) {
    const [, kind, name, body] = m,
      line = at(m.index);
    const fields = [];
    if (kind === "service") {
      let parsed = 0;
      for (const rpc of body.matchAll(
        /\brpc\s+(\w+)\s*\(\s*(stream\s+)?([\w.]+)\s*\)\s*returns\s*\(\s*(stream\s+)?([\w.]+)\s*\)\s*;/g,
      )) {
        parsed++;
        const method = "/" + qualify(name) + "/" + rpc[1];
        const input = qualify(rpc[3]),
          output = qualify(rpc[5]);
        add("grpc", method, {
          define: true,
          line,
          fields: [
            ["input", { type: (rpc[2] ? "stream " : "") + input }],
            ["output", { type: (rpc[4] ? "stream " : "") + output }],
          ],
        });
        for (const type of [input, output]) add("protobuf", type, { line });
      }
      if (parsed !== (body.match(/\brpc\b/g) ?? []).length)
        gap("Unsupported gRPC method");
    } else {
      for (const part of body
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean)) {
        if (/^(option|reserved|extensions)\s/.test(part)) continue;
        if (kind === "enum") {
          const v = /^(\w+)\s*=\s*(-?\d+)/.exec(part);
          if (v) fields.push([v[1], { value: Number(v[2]) }]);
          else gap("Unsupported Protobuf enum");
        } else {
          const f =
            /^(?:(optional|required|repeated)\s+)?([\w.]+)\s+(\w+)\s*=\s*(\d+)/.exec(
              part,
            );
          if (!f) {
            gap("Unsupported Protobuf field");
            continue;
          }
          fields.push([
            f[3],
            { type: [f[1], f[2]].filter(Boolean).join(" "), tag: Number(f[4]) },
          ]);
          if (
            !/^(?:double|float|u?int(?:32|64)|sint(?:32|64)|s?fixed(?:32|64)|bool|string|bytes)$/.test(
              f[2],
            )
          )
            add("protobuf", qualify(f[2]), { line });
        }
      }
      add("protobuf", qualify(name), {
        define: true,
        line,
        fields,
        enum: kind === "enum",
      });
    }
  }
  if (text.replace(/\{[^{}]*\}/g, "").match(/[{}]/))
    gap("Nested or invalid Protobuf blocks");
}
export function prisma(source, add, gap) {
  const text = comments(source),
    at = lineCounter(text);
  for (const m of text.matchAll(/\b(model|enum)\s+(\w+)\s*\{([^{}]*)\}/g)) {
    const [, kind, name, body] = m,
      line = at(m.index);
    const fields = [],
      columns = [];
    for (const row of body
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean)) {
      if (row.startsWith("@@")) continue;
      if (kind === "enum") {
        fields.push([
          row.split(/\s/)[0],
          { value: row.match(/@map\("([^"]+)"\)/)?.[1] },
        ]);
        continue;
      }
      const f = /^(\w+)\s+(\w+)(\[\]|\?)?(?=\s|$)/.exec(row);
      if (!f) {
        gap("Unsupported Prisma field");
        continue;
      }
      fields.push([f[1], { type: f[2] + (f[3] ?? "") }]);
      if (
        /^(String|Int|Float|Decimal|BigInt|Boolean|DateTime|Json|Bytes)$/.test(
          f[2],
        )
      )
        columns.push(
          (row.match(/@map\("([^"]+)"\)/)?.[1] ?? f[1]).toLowerCase(),
        );
      else add("prisma-enum", f[2], { line });
    }
    if (kind === "enum")
      add("prisma-enum", name, { define: true, line, fields });
    else {
      add("prisma", name[0].toLowerCase() + name.slice(1), {
        define: true,
        line,
        fields,
      });
      const table = body.match(/@@map\("([^"]+)"\)/)?.[1] ?? name;
      add("sql", table.toLowerCase(), { line, read: columns });
    }
  }
  if (/[{}]/.test(text.replace(/\{[^{}]*\}/g, "")))
    gap("Nested or invalid Prisma blocks");
  const envLine = lineCounter(text);
  for (const m of text.matchAll(/\benv\(\s*"(\w+)"\s*\)/g))
    add("env", m[1], { line: envLine(m.index) });
}

// Restricted unqualified SQL. Apply CREATE and ALTER in filename order.
// Never submit statements to a database or expose query text in a report.
export function sql(source, add, tables, file, gap, queryLine) {
  const text = source
    .replace(/'(?:''|[^'])*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (x) =>
      x.replace(/[^\n]/g, " "),
    )
    .replace(/["`](\w+)["`]/g, "$1")
    .toLowerCase();
  const at = lineCounter(text);
  for (const m of text.matchAll(/[^;]+/g)) {
    const q = m[0].trim().replace(/\s+/g, " "),
      line = queryLine ?? at(m.index + m[0].search(/\S|$/));
    const read = /^select\s+([\w,\s*]+?)\s+from\s+(\w+)\b(?!\.)/.exec(q);
    if (read) {
      const fields = read[1].split(",").map((x) => x.trim());
      if (fields.every((x) => /^\w+$/.test(x) || x === "*"))
        add("sql", read[2], { read: fields.filter((x) => x !== "*"), line });
    }
    if (queryLine) continue;
    const create =
      /^create\s+table\s+(?:if not exists\s+)?(\w+)\s*\(([\s\S]*)\)$/.exec(q);
    if (create) {
      const fields = new Map();
      for (const part of create[2].replace(/\([^()]*\)/g, "").split(",")) {
        const col = /^\s*(\w+)\s+(\w+)/.exec(part);
        if (col && !/^(primary|constraint|unique|check|foreign)$/.test(col[1]))
          fields.set(col[1], { type: col[2] });
      }
      if (tables.has(create[1])) gap("Ambiguous SQL table");
      tables.set(create[1], { fields, file, line });
    } else if (/^alter\s+table\b/.test(q)) {
      const a =
        /^alter\s+table\s+(\w+)\s+(add|drop|rename|alter)\s+(?:column\s+)?(?:if (?:not )?exists\s+)?(\w+)(?:\s+(?:(?:to|type)\s+)?(\w+))?/.exec(
          q,
        );
      const table = a && tables.get(a[1]);
      if (!table || q.includes(",")) {
        gap("Unresolved SQL migration");
        continue;
      }
      const [, name, op, key, value] = a;
      if (op !== "add" && !table.fields.has(key)) {
        gap("Unknown SQL column");
        continue;
      }
      if (op !== "drop" && !value) {
        gap("Unsupported SQL alteration");
        continue;
      }
      if (op === "rename") table.fields.set(value, table.fields.get(key) ?? {});
      if (op === "rename" || op === "drop") table.fields.delete(key);
      else table.fields.set(key, { type: value });
      add("migration", name, { provider: table.file, line });
      table.file = file;
      table.line = line;
    } else if (/^drop\s+table\b/.test(q)) {
      const drop = /^drop\s+table\s+(?:if exists\s+)?(\w+)/.exec(q);
      if (drop) tables.delete(drop[1]);
    } else if (/^(create\s+table|select)\b/.test(q) && !read)
      gap("Unsupported SQL statement");
  }
}

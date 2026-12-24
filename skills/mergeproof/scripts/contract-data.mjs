import { procedureReads } from "./procedure-reads.mjs";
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

// Mask quoted data and comments before splitting statements. A dollar-quoted
// procedure is opaque: never apply its conditional DDL to the top-level model.
function maskSQL(source, gap, bodies) {
  const token = /--[^\n]*|\/\*|'|"|\x60|\$(?:[a-zA-Z_]\w*)?\$/g;
  let cursor = 0,
    text = "";
  for (let m; (m = token.exec(source)); ) {
    const start = m.index,
      marker = m[0];
    let end = token.lastIndex,
      replacement = " ";
    if (marker === "/*") {
      let depth = 1;
      while (end < source.length && depth) {
        if (source.startsWith("/*", end)) {
          depth++;
          end += 2;
        } else if (source.startsWith("*/", end)) {
          depth--;
          end += 2;
        } else end++;
      }
      if (depth) {
        gap("Unterminated SQL comment");
        return text;
      }
    } else if (marker.startsWith("$")) {
      const close = source.indexOf(marker, end);
      if (close < 0) {
        gap("Unterminated SQL literal");
        return text;
      }
      end = close + marker.length;
      if (bodies)
        bodies.set(
          text.length + start - cursor,
          source.slice(start + marker.length, close),
        );
      replacement = "?";
    } else if (!marker.startsWith("--")) {
      const escape =
        marker === "'" &&
        /[Ee]/.test(source[start - 1] ?? "") &&
        !/\w/.test(source[start - 2] ?? "");
      while (end < source.length) {
        if (escape && source[end] === "\\") end += 2;
        else if (source[end] !== marker) end++;
        else if (source[end + 1] === marker) end += 2;
        else break;
      }
      if (end >= source.length) {
        gap("Unterminated SQL literal");
        return text;
      }
      if (marker !== "'") {
        replacement = source.slice(start + 1, end);
        if (!/^\w+$/.test(replacement)) {
          gap("Unsupported SQL identifier");
          replacement = "?";
        }
      } else replacement = "?";
      end++;
    }
    text +=
      source.slice(cursor, start) +
      replacement +
      source.slice(start, end).replace(/[^\n]/g, "");
    cursor = token.lastIndex = end;
  }
  return text + source.slice(cursor);
}

function partsSQL(body) {
  const parts = [];
  let start = 0,
    depth = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "(" || ch === "[") depth++;
    if ((ch === ")" || ch === "]") && --depth < 0) return;
    if (ch === "," && !depth) {
      parts.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (!depth) return [...parts, body.slice(start).trim()];
}

// Validate column references where the relation is available. Never assume
// that the unqualified search path implies a particular PostgreSQL schema.
function alteration(action, fields, tables, name, reads, reviews, observed) {
  const trigger = /^(enable|disable) trigger (\w+)$/.exec(action);
  if (trigger) {
    reviews.push({
      kind: "trigger",
      operation: trigger[1],
      trigger: trigger[2],
    });
    return;
  }
  const security = /^(enable|disable|force|no force) row level security$/.exec(
    action,
  );
  if (security) {
    reviews.push({ kind: "row-security", operation: security[1] });
    return;
  }
  const constraint = /^(add|drop) constraint (?:if exists )?(\w+)(.*)$/.exec(
    action,
  );
  if (constraint) {
    const [, op, key, rest] = constraint;
    reviews.push({ kind: "constraint", operation: op, constraint: key });
    const body = rest.trim();
    if (op === "drop" && /^(?:cascade|restrict)?$/.test(body)) return;
    if (op !== "add") return "Unsupported SQL constraint";
    if (/^check\s*\(.+\)(?: (?:not valid|no inherit))*$/.test(body)) return;
    const keyList =
      /^(unique|primary key|foreign key)\s*\(([\w, ]+)\)(.*)$/.exec(body);
    if (!keyList) return "Unsupported SQL constraint";
    const local = keyList[2].split(",").map((x) => x.trim());
    if (local.some((x) => !fields.has(x))) return "Unknown SQL column";
    if (keyList[1] !== "foreign key") return;
    const fk = /^references (\w+(?:\.\w+)?)\s*\(([\w, ]+)\)/.exec(
      keyList[3].trim(),
    );
    if (!fk) return "Unsupported SQL constraint";
    const relation = observed?.find((c) => c.schema + "." + c.name === fk[1]);
    const reference = relation && !tables.has(fk[1]) ? relation.name : fk[1];
    const target = reference === name ? fields : tables.get(reference)?.fields;
    const read = fk[2].split(",").map((x) => x.trim());
    if (read.length !== local.length) return "Mismatched SQL key length";
    if (!target) return "Unresolved SQL reference";
    if (read.some((x) => !target.has(x))) return "Unknown SQL column";
    reads.push({ name: reference, read });
    return;
  }
  const added = /^add (?:column )?(if not exists )?(\w+) (\w+)\b/.exec(action);
  if (added && !/^(constraint|foreign|unique|primary|check)$/.test(added[2])) {
    if (fields.has(added[2]))
      return added[1] ? undefined : "Duplicate SQL column";
    fields.set(added[2], { type: added[3] });
    return;
  }
  const drop =
    /^drop (?:column )?(if exists )?(\w+)(?: cascade| restrict)?$/.exec(action);
  if (drop) {
    if (!fields.delete(drop[2]) && !drop[1]) return "Unknown SQL column";
    return;
  }
  const change = /^(rename|alter) (?:column )?(\w+) (.+)$/.exec(action);
  if (!change) return "Unsupported SQL alteration";
  const [, op, key, value] = change;
  if (!fields.has(key)) return "Unknown SQL column";
  if (op === "rename") {
    const to = /^to (\w+)$/.exec(value);
    if (!to || fields.has(to[1])) return "Unsupported SQL alteration";
    fields.set(to[1], fields.get(key));
    fields.delete(key);
    return;
  }
  const type = /^(?:set data )?type (\w+)\b/.exec(value);
  if (type) fields.set(key, { type: type[1] });
  else if (
    /^(?:(?:set|drop) not null|drop default|set default .+)$/.test(value)
  )
    reviews.push({
      kind: "column-policy",
      operation: value.split(" ").slice(0, 2).join(" "),
      column: key,
    });
  else return "Unsupported SQL alteration";
}

// Restricted SQL. Apply top-level statements in migration order.
export function sql(
  source,
  add,
  tables,
  file,
  gap,
  queryLine,
  review,
  local,
  routines = new Map(),
  replay,
) {
  const bodies = new Map();
  const text = maskSQL(source, gap, bodies).toLowerCase(),
    at = lineCounter(text);
  for (const m of text.matchAll(/[^;]+/g)) {
    const q = m[0].trim().replace(/\s+/g, " "),
      line = queryLine ?? at(m.index + m[0].search(/\S|$/));
    if (queryLine && local && /^create table\b/.test(q)) {
      sql(q, (...args) => add(...args), local, file, gap, undefined, review);
      continue;
    }
    // Immediate statements bind to the schema at this point in the migration.
    // ALTER installs a new field map, leaving this snapshot unchanged.
    const immediate = (kind, name, data) => {
      const table = tables.get(name);
      add(
        kind,
        name,
        table && kind === "sql" ? { ...data, atStatement: { ...table } } : data,
      );
    };
    const reviewWrite = (item) => review?.({ file, line, ...item });
    if (/^(?:insert|update|delete)\b/.test(q)) {
      if (
        !procedureReads(
          q + ";",
          local?.size ? new Map([...tables, ...local]) : tables,
          queryLine ? add : immediate,
          line,
          "",
          reviewWrite,
        )
      )
        gap("Unverified SQL write");
      continue;
    }
    const call =
      /^select (\w+(?:\.\w+)?)\((?:[\d.?, +\-]|true|false|null)*\)$/.exec(q);
    if (call && !queryLine) {
      review?.({
        kind: "function-call",
        file,
        line,
        table: call[1],
        operation: "call",
      });
      continue;
    }
    const read = /^select ([\w, *]+) from (\w+(?:\.\w+)?)(?= |$)/.exec(q);
    if (read) {
      const cols = read[1].split(",").map((x) => x.trim());
      if (cols.every((x) => /^\w+$/.test(x) || x === "*"))
        add("sql", read[2], { read: cols.filter((x) => x !== "*"), line });
      else if (replay?.kind !== "probe" || !replay.checked)
        gap("Unsupported SQL statement");
    }
    if (queryLine) continue;
    if (/^(?:do |create (?:or replace )?(?:procedure|function) )/.test(q)) {
      // A quoted SET value or parameter default may precede the definition.
      // Resolve only the actual dollar-quoted AS body (or anonymous DO block).
      const marker = /^do\b/i.test(q) ? /\?/ : /\bas\s+(\?)/i;
      const match = marker.exec(m[0]);
      const body = match
        ? bodies.get(m.index + match.index + match[0].length - 1)
        : undefined;
      const fn =
        /^(?:create (?:or replace )?(?:procedure|function) )(\w+(?:\.\w+)?)/.exec(
          q,
        );
      review?.({
        kind: "procedure",
        file,
        line,
        table: fn?.[1] ?? "DO",
        operation: fn ? "define" : "execute",
      });
      const code =
        body === undefined
          ? undefined
          : maskSQL(body, gap)
              .toLowerCase()
              .replace(/\s+/g, " ")
              .trim()
              .replace(/\bis (?:not )?distinct from\b/g, "<>");
      // Keep overloads independent. Only an explicit replacement with the
      // same signature supersedes uses from an earlier stored routine.
      const version = {};
      const signature =
        /^create (or replace )?((?:procedure|function) [\w.]+\s*\([^()]*\))/.exec(
          q,
        );
      if (signature) {
        const key = signature[2].replace(/\s*([(),])\s*/g, "$1");
        const previous = routines.get(key);
        if (previous && signature[1]) previous.replaced = true;
        if (previous && !signature[1]) gap("Ambiguous SQL routine");
        routines.set(key, version);
      }
      const bind = fn
        ? (kind, name, data) => add(kind, name, { ...data, routine: version })
        : immediate;
      const revoke =
        /if exists \(select (?:1 )?from pg_roles where rolname\s*=\s*\?\) then revoke all on ([\w., ]+) from \w+; end if;/g;
      if (!fn && code) {
        const privileges = [];
        const rest = code.replace(revoke, (_, names) => {
          privileges.push(...names.split(",").map((x) => x.trim()));
          return "";
        });
        if (
          /^begin\s+end;?$/.test(rest) &&
          privileges.length &&
          privileges.every((x) => tables.has(x))
        ) {
          for (const table of privileges)
            review?.({
              file,
              line,
              table,
              kind: "privilege",
              operation: "revoke",
              conditional: true,
            });
          continue;
        }
      }
      const guarded =
        !fn &&
        code &&
        (/^begin alter table (\w+(?:\.\w+)?) (add constraint [^;]+); exception when duplicate_object then null; end\s*;?$/.exec(
          code,
        ) ??
          /^begin if not exists \( ?select 1 from pg_constraint where conname\s*=\s*\? ?\) then alter table (\w+(?:\.\w+)?) (add constraint [^;]+); end if; end;?$/.exec(
            code,
          ));
      if (guarded && tables.has(guarded[1])) {
        const [, name, action] = guarded,
          reads = [],
          reviews = [];
        const failure = alteration(
          action,
          tables.get(name).fields,
          tables,
          name,
          reads,
          reviews,
          replay?.columns,
        );
        if (failure) gap(failure);
        else {
          add("migration", name, { provider: tables.get(name).file, line });
          for (const item of reads)
            add("sql", item.name, { read: item.read, line });
        }
        for (const item of reviews)
          review?.({ file, line, table: name, conditional: true, ...item });
        continue;
      }
      const executed =
        /^do\b/.test(q) &&
        !fn &&
        code !== undefined &&
        replay?.kind === "migration" &&
        replay.checked;
      // A static schema cannot predict dynamic commands or branch outcomes.
      // Keep embedded queries visible when their column references are opaque.
      if (
        code === undefined ||
        /\b(?:alter|drop|create|truncate|execute|rename|grant|revoke)\b/i.test(
          code,
        )
      ) {
        if (!executed) gap("Unsupported SQL procedural body");
      } else if (
        /\b(?:select|insert|update|delete|merge|from|join|copy|perform)\b/i.test(
          code,
        ) &&
        !procedureReads(code, tables, bind, line, q, reviewWrite) &&
        !executed
      )
        gap("Unverified SQL procedural queries");
      continue;
    }
    const create =
      /^create table (if not exists )?(\w+(?:\.\w+)?)\s*\((.*)\)$/.exec(q);
    if (create) {
      const [, guard, name, body] = create;
      if (tables.has(name)) {
        if (!guard) gap("Ambiguous SQL table");
        continue;
      }
      const fields = new Map(),
        parts = partsSQL(body);
      if (!parts) {
        gap("Unsupported SQL statement");
        continue;
      }
      for (const part of parts) {
        if (/^(?:primary|constraint|unique|check|foreign)\b/.test(part))
          continue;
        const col = /^(\w+) (\w+)/.exec(part);
        if (!col || fields.has(col[1])) {
          gap("Unsupported SQL column");
          continue;
        }
        fields.set(col[1], { type: col[2] });
      }
      tables.set(name, { fields, file, line });
    } else if (/^alter table\b/.test(q)) {
      const parsed =
        /^alter table (?:if exists )?(?:only )?(\w+(?:\.\w+)?) (.+)$/.exec(q);
      const name = parsed?.[1],
        table = tables.get(name),
        actions = parsed && partsSQL(parsed[2]);
      if (!table || !actions) {
        gap("Unresolved SQL migration");
        continue;
      }
      const fields = new Map(table.fields),
        reads = [],
        reviews = [];
      let failure;
      for (const action of actions) {
        failure = alteration(
          action,
          fields,
          tables,
          name,
          reads,
          reviews,
          replay?.columns,
        );
        if (failure) break;
      }
      if (failure) {
        gap(failure);
        continue;
      }
      for (const item of reviews)
        review?.({ file, line, table: name, ...item });
      for (const item of reads)
        add("sql", item.name, { read: item.read, line });
      add("migration", name, { provider: table.file, line });
      if (
        fields.size !== table.fields.size ||
        [...fields].some(([k, v]) => table.fields.get(k) !== v)
      ) {
        table.fields = fields;
        table.file = file;
        table.line = line;
      }
    } else if (/^drop table\b/.test(q)) {
      const drop =
        /^drop table (?:if exists )?(\w+(?:\.\w+)?)(?: cascade| restrict)?$/.exec(
          q,
        );
      if (drop) tables.delete(drop[1]);
      else gap("Unsupported SQL statement");
    } else if (
      /^(create table|select)\b/.test(q) &&
      !read &&
      !(replay?.kind === "probe" && replay.checked && /^select\b/.test(q))
    )
      gap("Unsupported SQL statement");
  }
  if (replay?.kind === "migration") {
    const observed = new Map();
    for (const { name, column_name, type } of replay.columns) {
      if (!observed.has(name)) observed.set(name, new Map());
      observed.get(name).set(column_name, { type });
    }
    for (const [name, fields] of observed)
      if (!tables.has(name)) tables.set(name, { fields, file, line: 1 });
  }
}

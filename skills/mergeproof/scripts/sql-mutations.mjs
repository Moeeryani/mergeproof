// Only column existence is compared here. A SQL write may supply a subset
// of columns, unlike an API payload. Do not infer required fields or defaults.
const id = (t) => typeof t === "string" && /^[a-z_]\w*$/.test(t);

function close(tokens, start) {
  if (tokens[start] !== "(") return -1;
  let depth = 0;
  for (let i = start; i < tokens.length; i++) {
    if (tokens[i] === "(") depth++;
    if (tokens[i] === ")" && --depth === 0) return i;
  }
  return -1;
}
function clause(tokens, word, start = 0) {
  for (let i = start; i < tokens.length; i++) {
    if (tokens[i] === word) return i;
    if (tokens[i] === "(") {
      i = close(tokens, i);
      if (i < 0) return -1;
    }
  }
  return -1;
}
function split(tokens) {
  let depth = 0,
    start = 0;
  const parts = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === "(" || tokens[i] === "[") depth++;
    if ((tokens[i] === ")" || tokens[i] === "]") && --depth < 0) return [];
    if (tokens[i] === "," && !depth) {
      if (i === start) return [];
      parts.push(tokens.slice(start, i));
      start = i + 1;
    }
  }
  return depth || start === tokens.length
    ? []
    : [...parts, tokens.slice(start)];
}
function columns(tokens) {
  const parts = split(tokens);
  if (!parts.length || !parts.every((x) => x.length === 1 && id(x[0]))) return;
  const names = parts.flat();
  if (new Set(names).size === names.length) return names;
}
function relation(tokens, start) {
  let i = start;
  if (!id(tokens[i])) return;
  let name = tokens[i++];
  if (tokens[i] === "." && id(tokens[i + 1])) {
    name += "." + tokens[i + 1];
    i += 2;
  }
  if (tokens[i] === "as") {
    if (!id(tokens[i + 1])) return;
    i += 2;
  } else if (
    id(tokens[i]) &&
    ![
      "set",
      "where",
      "using",
      "values",
      "select",
      "returning",
      "default",
    ].includes(tokens[i])
  )
    i++;
  return { name, end: i };
}

// Delegate source expressions to the same alias resolver used for SELECT.
// Only one level of correlated EXISTS / IN is supported for mutations.
export function select(tokens, resolve) {
  const outer = [],
    nested = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === "(" && tokens[i + 1] === "select") {
      const end = close(tokens, i);
      if (end < 0) return false;
      const body = tokens.slice(i + 2, end);
      if (body.includes("select") || body.includes("into")) return false;
      if (
        !["exists", "in"].includes(tokens[i - 1]) &&
        split(body.slice(0, clause(body, "from"))).length !== 1
      )
        return false;
      nested.push(body);
      outer.push("?");
      i = end;
    } else outer.push(tokens[i]);
  }
  if (outer.includes("select") || outer.includes("into")) return false;
  const scope = new Map();
  if (!resolve(outer, undefined, scope)) return false;
  return nested.every((t) => resolve(t, scope));
}

export function mutation(tokens, tables, reads, resolve, standalone) {
  if (tokens.length > 8192) return;
  const returned = clause(tokens, "returning");
  let output = [];
  if (returned >= 0) {
    if (!standalone) return;
    const names = tokens.slice(returned + 1);
    output = names.length === 1 && names[0] === "*" ? [] : columns(names);
    if (!output) return;
    tokens = tokens.slice(0, returned);
  }
  const op = tokens[0],
    insert = op === "insert",
    update = op === "update";
  if (!update && tokens[1] !== (insert ? "into" : "from")) return;
  const start = update ? 1 : 2;
  const target = relation(tokens, start);
  if (!target || !tables.has(target.name)) return;
  const { name, end } = target;
  const base = tokens.slice(start, end);
  const fields = reads.get(name) ?? new Set();
  reads.set(name, fields);
  for (const col of output) fields.add(col);
  const written = new Set();
  // PostgreSQL can expand a typed record into a full row. Require the
  // record type, source relation and alias to agree before binding fields.
  if (insert && tokens[end] === "select") {
    const source = tokens.slice(end + 1);
    const from = clause(source, "from");
    if (from < 0) return;
    const record =
      /^\(jsonb_populate_record\(null::(\w+(?:\.\w+)?),to_jsonb\((\w+)\)\|\|\?::jsonb\)\)\.\*$/.exec(
        source.slice(0, from).join(""),
      );
    const ref = relation(source, from + 1);
    if (
      !record ||
      record[1] !== name ||
      ref?.name !== name ||
      source[ref.end - 1] !== record[2]
    )
      return;
    if (!select(["1", ...source.slice(from)], resolve)) return;
    for (const field of tables.get(name).fields.keys()) fields.add(field);
    return {
      kind: "sql-write",
      table: name,
      operation: op,
      columns: [...tables.get(name).fields.keys()],
      wholeRow: true,
    };
  }
  function assignments(parts, extra, condition, upsert = false) {
    const expressions = split(parts);
    if (!expressions.length) return false;
    const seen = new Set(),
      projection = [];
    for (const [column, equals, ...rhs] of expressions) {
      if (!id(column) || seen.has(column) || equals !== "=" || !rhs.length)
        return false;
      seen.add(column);
      written.add(column);
      fields.add(column);
      if (projection.length) projection.push(",");
      projection.push(...rhs);
    }
    const context = upsert
      ? [
          "join",
          ...name.split(".").flatMap((x, i) => (i ? [".", x] : [x])),
          "as",
          "excluded",
        ]
      : extra;
    return select(
      [...projection, "from", ...base, ...context, ...condition],
      resolve,
    );
  }
  function conflict(t) {
    if (!t.length) return true;
    if (t[0] !== "on" || t[1] !== "conflict") return false;
    let k = 2;
    if (t[k] === "(") {
      const last = close(t, k);
      if (last < 0) return false;
      const keys = columns(t.slice(k + 1, last));
      if (!keys) return false;
      for (const key of keys) fields.add(key);
      k = last + 1;
    }
    if (t[k++] !== "do") return false;
    if (t[k] === "nothing") return k === t.length - 1;
    if (t[k] !== "update" || t[k + 1] !== "set" || k === 3) return false;
    const where = t.indexOf("where", k + 2);
    return assignments(
      t.slice(k + 2, where < 0 ? t.length : where),
      [],
      where < 0 ? [] : t.slice(where),
      true,
    );
  }
  if (insert && tokens.slice(end).join(" ") === "default values") {
    return { kind: "sql-write", table: name, operation: op, columns: [] };
  }
  if (insert) {
    const implicit = tokens[end] === "values";
    const last = implicit ? end - 1 : close(tokens, end);
    if (last < 0) return;
    const cols = implicit
      ? [...tables.get(name).fields.keys()]
      : columns(tokens.slice(end + 1, last));
    if (!cols) return;
    for (const col of cols) {
      fields.add(col);
      written.add(col);
    }
    const suffix = tokens.findIndex(
      (x, i) => x === "on" && tokens[i + 1] === "conflict",
    );
    const source = tokens.slice(last + 1, suffix < 0 ? tokens.length : suffix);
    if (source[0] === "values") {
      const rows = split(source.slice(1));
      if (!rows.length) return;
      for (const row of rows) {
        if (row[0] !== "(" || close(row, 0) !== row.length - 1) return;
        const values = row.slice(1, -1);
        if (
          split(values).length !== cols.length ||
          values.some((x) =>
            ["from", "select", "insert", "delete", "update"].includes(x),
          )
        )
          return;
        // VALUES cannot reference the target row.
        if (!resolve(values, undefined, undefined, true)) return;
      }
    } else if (source[0] === "select") {
      const from = clause(source, "from");
      if (from < 2) return;
      const projection = split(
        source.slice(source[1] === "distinct" ? 2 : 1, from),
      );
      if (
        projection.length !== cols.length ||
        projection.some((x) => x.at(-1) === "*")
      )
        return;
      if (!select(source.slice(1), resolve)) return;
    } else return;
    if (suffix >= 0 && !conflict(tokens.slice(suffix))) return;
  } else {
    const marker = update ? "from" : "using";
    const where = clause(tokens, "where", end);
    const head = tokens.slice(end, where < 0 ? tokens.length : where);
    const condition = where < 0 ? [] : tokens.slice(where);
    if (condition.length === 1) return;
    const via = clause(head, marker);
    const extra = via < 0 ? [] : ["join", ...head.slice(via + 1)];
    if (via >= 0 && relation(head, via + 1)?.end !== head.length) return;
    if (update) {
      if (
        head[0] !== "set" ||
        !assignments(
          head.slice(1, via < 0 ? head.length : via),
          extra,
          condition,
        )
      )
        return;
    } else if (
      (head.length && via !== 0) ||
      !select(["1", "from", ...base, ...extra, ...condition], resolve)
    )
      return;
  }
  return {
    kind: "sql-write",
    table: name,
    operation: op,
    columns: [...written],
  };
}

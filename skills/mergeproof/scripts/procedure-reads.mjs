import { mutation, select } from "./sql-mutations.mjs";
// Static PL/pgSQL reads only. Input has already been stripped of quoted
// values and comments. Never guess a binding when more than one is possible.
const identifier = (x) => typeof x === "string" && /^[a-z_]\w*$/.test(x);
const keywords = new Set(
  "and or not in exists is true false null like ilike between asc desc nulls first last distinct on where join inner left right outer full cross order group having interval default by limit offset for update share no nowait skip locked case when then else end".split(
    " ",
  ),
);
const unsupported = new Set(
  "union intersect except using natural returning window over fetch recursive".split(
    " ",
  ),
);

function query(
  tokens,
  tables,
  records,
  reads,
  locals,
  scope,
  valuesOnly = false,
) {
  if (tokens.length > 8192) return false;
  const from = valuesOnly ? tokens.length : tokens.indexOf("from");
  if (
    from < 1 ||
    (!valuesOnly && tokens.lastIndexOf("from") !== from) ||
    tokens.some((t) => unsupported.has(t))
  )
    return false;
  const into = tokens.indexOf("into");
  const projection = tokens.slice(0, into < 0 ? from : into);
  if (!projection.length) return false;
  const targets = into < 0 ? [] : tokens.slice(into + 1, from);
  if (
    into >= 0 &&
    (into > from ||
      targets.length % 2 !== 1 ||
      !targets.every((t, i) => (i % 2 ? t === "," : identifier(t))))
  )
    return false;
  const sources = new Map(),
    localColumns = new Set(),
    virtual = new Set(),
    relations = [];
  const expression = [...projection];
  let grouped = false;
  let i = from,
    depth = 0;
  while (i < tokens.length) {
    const word = tokens[i++];
    if (!depth && word === "group" && tokens[i] === "by") grouped = true;
    if (grouped && word === ",") continue;
    if (word === "with") return false;
    if (
      !depth &&
      sources.size &&
      (word === "," || (word === "join" && tokens[i] === "lateral"))
    ) {
      if (word === "join") i++;
      if (
        !/^jsonb_array_elements(?:_text)?$/.test(tokens[i++]) ||
        tokens[i++] !== "("
      )
        return false;
      const owner = sources.get(tokens[i++]);
      if (!owner || tokens[i++] !== "." || !identifier(tokens[i])) return false;
      owner.add(tokens[i++]);
      while (
        tokens[i] === "-" &&
        tokens[i + 1] === ">" &&
        tokens[i + 2] === "?"
      )
        i += 3;
      if (tokens[i++] !== ")") return false;
      if (tokens[i] === "as") i++;
      const item = tokens[i++];
      if (
        !identifier(item) ||
        sources.has(item) ||
        virtual.has(item) ||
        keywords.has(item)
      )
        return false;
      virtual.add(item);
      continue;
    }
    if (word === "from" || word === "join") {
      if (depth || !identifier(tokens[i])) return false;
      let name = tokens[i++];
      if (tokens[i] === "." && identifier(tokens[i + 1])) {
        name += "." + tokens[i + 1];
        i += 2;
      }
      // JSON iterators over one local variable have a known in-memory shape.
      if (tokens[i] === "(") {
        if (
          sources.size ||
          localColumns.size ||
          (!/^jsonb_(?:each|array_elements(?:_text)?)$/.test(name) &&
            name !== "unnest")
        )
          return false;
        i++;
        const arg = tokens[i++];
        if (!identifier(arg) || (name === "unnest" && !locals.has(arg)))
          return false;
        if (tokens[i] === ".") {
          const field = tokens[i + 1];
          if (!identifier(field)) return false;
          if (arg !== "old" && arg !== "new") {
            if (!records.get(arg)?.fields) return false;
            records.get(arg).fields.add(field);
          }
          i += 2;
        }
        while (
          tokens[i] === "-" &&
          tokens[i + 1] === ">" &&
          tokens[i + 2] === "?"
        )
          i += 3;
        if (tokens[i++] !== ")") return false;
        if (tokens[i] === "with" && tokens[i + 1] === "ordinality") {
          i += 2;
          if (tokens[i] === "as") i++;
          if (!identifier(tokens[i++]) || tokens[i++] !== "(") return false;
          const first = tokens[i++],
            comma = tokens[i++],
            second = tokens[i++];
          if (
            !identifier(first) ||
            !identifier(second) ||
            first === second ||
            comma !== "," ||
            tokens[i++] !== ")" ||
            name === "jsonb_each"
          )
            return false;
          localColumns.add(first);
          localColumns.add(second);
          continue;
        }
        if (name === "jsonb_each") localColumns.add("key");
        if (name !== "unnest") localColumns.add("value");
        if (tokens[i] === "as") i++;
        if (identifier(tokens[i]) && !keywords.has(tokens[i]))
          virtual.add(tokens[i++]);
        continue;
      }
      if (!tables.has(name)) return false;
      if (relations.length >= 64) return false;
      relations.push(tables.get(name).fields);
      let alias = name.split(".").pop();
      if (tokens[i] === "as") {
        i++;
        if (!identifier(tokens[i])) return false;
        alias = tokens[i++];
      } else if (identifier(tokens[i]) && !keywords.has(tokens[i]))
        alias = tokens[i++];
      if (
        sources.has(alias) ||
        virtual.has(alias) ||
        (records.has(alias) && !records.get(alias).outer) ||
        alias === "old" ||
        alias === "new"
      )
        return false;
      const fields = reads.get(name) ?? new Set();
      sources.set(alias, fields);
      reads.set(name, fields);
      continue;
    }
    if (word === "(") depth++;
    if (word === ")") depth--;
    if (word === "," && depth === 0) return false;
    expression.push(word);
  }
  if (depth !== 0) return false;
  if (scope) {
    for (const [alias, fields] of sources)
      scope.set(alias, { fields, outer: true });
    for (const alias of virtual) scope.set(alias, { virtual: true });
  }
  const single = sources.size === 1 ? [...sources.values()][0] : undefined;
  for (let n = 0; n < expression.length; n++) {
    const t = expression[n];
    if (t === ".") return false;
    if (
      (t === "array" && expression[n + 1] === "[") ||
      (expression[n + 1] === "=" && expression[n + 2] === ">")
    )
      continue;
    if (!identifier(t)) continue;
    if (expression[n + 1] === ".") {
      const field = expression[n + 2];
      if (!identifier(field) && field !== "*") return false;
      n += 2;
      if (t === "new" || t === "old") continue;
      const owner = sources.get(t) ?? records.get(t)?.fields;
      if (!owner) return false;
      if (field !== "*") owner.add(field);
    } else if (
      !keywords.has(t) &&
      expression[n + 1] !== "(" &&
      expression[n - 1] !== "::"
    ) {
      if (
        localColumns.has(t) ||
        virtual.has(t) ||
        locals.has(t) ||
        records.get(t)?.virtual
      ) {
        if (relations.some((fields) => fields.has(t))) return false;
        continue;
      }
      if (!single || virtual.size) return false;
      single.add(t);
    }
  }
  const row =
    projection.length === 1 && projection[0] === "*"
      ? single
      : projection.length === 3 &&
          projection[1] === "." &&
          projection[2] === "*"
        ? sources.get(projection[0])
        : undefined;
  if (row && targets.length === 1) {
    if (records.has(targets[0]) && records.get(targets[0]).fields !== row)
      return false;
    records.set(targets[0], { fields: row });
  }
  return true;
}

export function procedureReads(code, tables, add, line, signature, review) {
  if (!code || code.length > 100000) return false;
  if (!signature) code = code.replace(/%(?:\(\w+\))?[sbt]\b|\$\d+\b/g, "?");
  const tokens = code.match(/[a-z_]\w*|\d+(?:\.\d+)?|::|[^\s]/g) ?? [];
  const records = new Map(),
    reads = new Map(),
    locals = new Set();
  const params =
    /\b(?:procedure|function) [\w.]+\s*\(([^)]*)\)/.exec(signature)?.[1] ?? "";
  for (const arg of params.split(",")) {
    const name = /^\s*(?:(?:in|out|inout) )?(\w+) \w+/.exec(arg);
    if (name) locals.add(name[1]);
  }
  for (const m of code.matchAll(/\bdeclare (\w+)\s+[\w.]+/g)) locals.add(m[1]);
  const block = code.match(/^declare (.*?)\bbegin\b/)?.[1];
  if (block)
    for (const decl of block.split(";")) {
      const name = /^\s*(?:declare )?(\w+) \w+/.exec(decl);
      if (name) locals.add(name[1]);
    }
  let balance = 0;
  for (const token of tokens) {
    if (token === "(") balance++;
    if (token === ")" && --balance < 0) return false;
    if (token === ";" && balance) return false;
  }
  if (balance) return false;
  if (tokens.at(-1) !== ";" && tokens[0] === "select") tokens.push(";");
  const writes = [];
  const resolve = (terms, outer, scope, valuesOnly) =>
    query(
      terms,
      tables,
      outer ? new Map([...records, ...outer]) : records,
      reads,
      locals,
      scope,
      valuesOnly,
    );
  let seen = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    // Resolve accesses outside queries only after the record was assigned.
    if (
      t === "from" &&
      tokens[i - 5] === "substring" &&
      tokens[i - 4] === "(" &&
      records.has(tokens[i - 3]) &&
      tokens[i - 2] === "."
    )
      continue;
    if (tokens[i + 1] === "." && identifier(tokens[i + 2]))
      records.get(t)?.fields.add(tokens[i + 2]);
    if (t === "insert" || t === "update" || t === "delete") {
      const end = tokens.indexOf(";", i);
      if (end === -1) return false;
      const write = mutation(
        tokens.slice(i, end),
        tables,
        reads,
        resolve,
        !signature,
      );
      if (!write) return false;
      writes.push(write);
      i = end;
      seen = true;
      continue;
    }
    if (
      t === "from" ||
      t === "join" ||
      t === "merge" ||
      t === "copy" ||
      t === "with"
    )
      return false;
    if (t !== "select" && t !== "perform") continue;
    // The outer SELECT EXISTS has no table of its own.
    if (
      tokens[i + 1] === "exists" &&
      tokens[i + 2] === "(" &&
      tokens[i + 3] === "select"
    )
      continue;
    if (
      t === "select" &&
      locals.has(tokens[i + 1]) &&
      ["and", "or"].includes(tokens[i + 2]) &&
      tokens[i + 3] === "exists" &&
      tokens[i + 4] === "(" &&
      tokens[i + 5] === "select"
    )
      continue;
    const start = i + 1;
    let depth = 0;
    for (i = start; i < tokens.length; i++) {
      const word = tokens[i];
      if (word === ";" || word === "loop" || (word === ")" && !depth)) break;
      if (word === "(") depth++;
      if (word === ")") depth--;
      if (word === "perform") return false;
    }
    if (depth || i === tokens.length) return false;
    const body = tokens.slice(start, i);
    if (
      t === "perform" &&
      body[0] === "set_config" &&
      body[1] === "(" &&
      body.at(-1) === ")" &&
      resolve(body, undefined, undefined, true)
    ) {
      seen = true;
      continue;
    }
    if (body.includes("select")) {
      if (
        !body.some((t) => /^jsonb_array_elements(?:_text)?$/.test(t)) ||
        !select(body, resolve)
      )
        return false;
    } else if (!resolve(body)) return false;
    seen = true;
  }
  for (const [name, fields] of reads)
    add("sql", name, { line, read: [...fields] });
  for (const write of writes) review?.(write);
  return seen;
}

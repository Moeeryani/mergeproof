// Explicit programmatic API for a trusted local harness. The CLI, editor and
// scan workers never load a driver or run SQL from the audited repository.
const receipts = new WeakMap();
const catalog = `SELECT c.relname AS name, a.attname AS column_name,
  t.typname AS type, n.nspname AS schema
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
JOIN pg_attribute a ON a.attrelid=c.oid
JOIN pg_type t ON t.oid=a.atttypid
WHERE n.nspname=current_schema() AND c.oid=to_regclass(quote_ident(c.relname))
AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
ORDER BY c.relname, a.attnum`;

async function observe(db, names) {
  if (!names.length) return [];
  const rows = (await db.query(catalog)).rows.filter((x) =>
    names.includes(x.name),
  );
  if (names.some((name) => !rows.some((row) => row.name === name)))
    throw Error("Missing replay relation");
  return rows;
}

async function execute(PGlite, plan) {
  const files = new Map(),
    variants = [],
    steps = new Map();
  function remember({ file, text }, kind) {
    if (
      !file?.endsWith(".sql") ||
      typeof text !== "string" ||
      !text.trim() ||
      files.has(file)
    )
      throw Error("Invalid or duplicate SQL input");
    files.set(file, text);
    steps.set(file, { kind, columns: [], checked: true });
  }
  for (const item of plan.migrations) remember(item, "migration");
  for (const item of plan.probes ?? []) remember(item, "probe");
  for (const variant of plan.variants) {
    if (!variant.name || variants.includes(variant.name))
      throw Error("Invalid replay variant");
    const db = new PGlite("memory://");
    try {
      await variant.setup?.(db);
      const pending = new Set(variant.extra ?? []);
      for (const input of plan.migrations) {
        const { file } = input;
        for (const step of pending) {
          if (step.before !== file) continue;
          if (!files.has(step.file)) remember(step, "alternate");
          if (
            steps.get(step.file).kind !== "alternate" ||
            files.get(step.file) !== step.text
          )
            throw Error("Conflicting alternate migration");
          const alternate = steps.get(step.file);
          if (alternate.before && alternate.before !== file)
            throw Error("Conflicting alternate insertion point");
          alternate.before = file;
          await db.exec(step.text);
          await step.after?.(db);
          pending.delete(step);
        }
        await db.exec(files.get(file));
        const columns = await observe(db, input.observe ?? []);
        const step = steps.get(file);
        if (
          variants.length &&
          JSON.stringify(step.columns) !== JSON.stringify(columns)
        )
          throw Error("Divergent PostgreSQL schema at " + file);
        step.columns = columns;
        if ((await variant.check?.(db, file)) !== true) step.checked = false;
      }
      if (pending.size) throw Error("Missing migration insertion point");
      for (const { file } of plan.probes ?? []) {
        const result = await db.exec(files.get(file));
        if (!result.length) throw Error("Empty PostgreSQL probe");
        if ((await variant.check?.(db, file, result)) !== true)
          steps.get(file).checked = false;
      }
      await variant.finish?.(db);
      variants.push(variant.name);
    } finally {
      await db.close();
    }
  }
  if (!variants.length) throw Error("No PostgreSQL variants");
  return {
    files,
    steps,
    summary: {
      variants,
      migrations: plan.migrations.length,
      probes: plan.probes?.length ?? 0,
      alternate: [...steps]
        .filter(([, x]) => x.kind === "alternate")
        .map(([f]) => f),
      observed: [...steps.values()].flatMap((x) => [
        ...new Set(x.columns.map((c) => c.name)),
      ]),
    },
  };
}

// Keep the receipt process-local. Failed variants cannot issue partial evidence.
// Only reviewed inputs supplied explicitly by the caller reach the engine.
export async function replayPostgres(PGlite, plans) {
  const result = new Map();
  for (const plan of plans) {
    const record = await execute(PGlite, plan);
    for (const ref of plan.refs) {
      if (result.has(ref)) throw Error("Duplicate replay revision");
      result.set(ref, record);
    }
  }
  const token = Object.freeze({});
  receipts.set(token, result);
  return token;
}

export function verifiedSnapshot(store, ref, documents, gap) {
  if (store.postgresReplay === undefined) return;
  const record = receipts.get(store.postgresReplay)?.get(ref);
  if (!record) {
    gap("PostgreSQL replay missing for " + ref);
    return;
  }
  const available = new Set(documents);
  for (const [file, text] of record.files) {
    if (
      !available.has(file) ||
      store.tree(ref).get(file)?.mode !== "100644" ||
      store.read.optional(ref, file) !== text
    ) {
      gap("PostgreSQL replay input mismatch in " + file);
      return;
    }
  }
  return record;
}

// A trusted harness exercises both branches before the read-only scan.
// No source, command, callback or serialized attestation is executed by audit.
const receipts = new WeakMap();
const key = (ref, file, { line, left, op, right }) =>
  JSON.stringify([ref, file, line, left, op, right]);
const predicates = new Map([
  ["<", (a, b) => a < b],
  ["===", (a, b) => a === b],
]);
export async function probeGuards(specs) {
  const table = new Map();
  for (const spec of specs) {
    const { file, text, op, cases, refs, accepts } = spec;
    const compare = predicates.get(op);
    if (!compare || !text || !refs.length) throw Error("Invalid guard probe");
    for (const ref of refs) {
      const outcomes = new Set();
      for (const { left, right } of cases) {
        if (
          !(Number.isFinite(left) && Number.isFinite(right)) &&
          !(
            op === "===" &&
            typeof left === "string" &&
            typeof right === "string"
          )
        )
          throw Error("Invalid operands");
        const expected = compare(left, right);
        const actual = await accepts({ ref, text, left, right });
        if (actual !== expected)
          throw Error("Unexpected guard outcome in " + file);
        outcomes.add(actual);
      }
      if (outcomes.size !== 2) throw Error("Guard must exercise both branches");
      const id = key(ref, file, spec);
      if (table.has(id)) throw Error("Duplicate guard evidence");
      table.set(id, { text, count: cases.length });
    }
  }
  const token = Object.freeze({});
  receipts.set(token, table);
  return token;
}

export function guardCases(store, refs, file, rule) {
  const table = receipts.get(store.guardEvidence);
  if (!table || rule.kind !== "guard") return;
  const counts = {};
  for (const [side, ref] of Object.entries(refs)) {
    const result = table.get(key(ref, file, rule));
    if (
      !result ||
      store.tree(ref).get(file)?.mode !== "100644" ||
      store.read.optional(ref, file) !== result.text
    )
      return;
    counts[side] = result.count;
  }
  return counts;
}

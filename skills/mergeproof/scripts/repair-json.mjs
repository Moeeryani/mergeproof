import { segments, lookup } from "./data.mjs";
import { ops } from "./business.mjs";

// JSON.parse validates the entire document first. Locate the exact token to
// replace without serializing unrelated numbers, whitespace or key ordering.
function locate(text, keys) {
  const value = JSON.parse(text);
  const tokens = /"(?:[^"\\]|\\.)*"|[^\s,{}[\]:]+|[^\s]/gy;
  let pos = 0,
    match;
  function take() {
    while (/\s/.test(text[pos] ?? "")) pos++;
    tokens.lastIndex = pos;
    const token = tokens.exec(text)?.[0];
    if (!token) throw Error("Invalid JSON token");
    pos = tokens.lastIndex;
    return token;
  }
  function visit(first, depth, onPath) {
    if (depth > 100) throw Error("JSON depth exceeds 100");
    const start = pos - first.length;
    if (first === "{" || first === "[") {
      const object = first === "{",
        end = object ? "}" : "]";
      let token = take(),
        i = 0;
      const seen = new Set();
      while (token !== end) {
        const key = object ? JSON.parse(token) : String(i++);
        if (seen.has(key)) throw Error("Duplicate JSON key");
        seen.add(key);
        if (object) {
          take();
          token = take();
        }
        visit(token, depth + 1, onPath && keys[depth] === key);
        token = take();
        if (token === ",") token = take();
      }
    }
    if (onPath && depth === keys.length) match = { start, end: pos };
  }
  visit(take(), 0, true);
  if (!match) throw Error("Missing endpoint");
  return { value, ...match };
}

function endpoint(store, ref, side) {
  const { file, pointer, selectors } = side;
  if (
    !/^([A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.json$/i.test(file) ||
    selectors !== undefined ||
    pointer.length > 1024
  )
    throw Error("Repair requires simple JSON paths without selectors");
  const text = new TextDecoder("utf8", { fatal: true, ignoreBOM: true }).decode(
    store.blob(ref, file),
  );
  if (text.length > 256000)
    throw Error("Repair document exceeds 256000 characters");
  const keys = segments(pointer);
  const { value, start, end } = locate(text, keys);
  const selected = lookup(value, pointer);
  if (
    typeof selected === "number" &&
    !/^(0|[1-9][0-9]*)$/.test(text.slice(start, end))
  )
    throw Error("Expected nonnegative safe integers");
  return { text, start, end, file, pointer, value: selected };
}

export function propose(store, r, probe, capacity) {
  const { left, right, op } = probe;
  const [request, provider] = op === "contains" ? [right, left] : [left, right];
  const refs = {
    base: r.base,
    target: r.target,
    source: r.source,
    candidate: r.tree,
  };
  const selected = endpoint(store, r.tree, provider);
  const inputs = {},
    limits = {};
  for (const [name, ref] of Object.entries(refs)) {
    inputs[name] = endpoint(store, ref, request).value;
    limits[name] = endpoint(store, ref, provider).value;
  }
  const { file, pointer, text, start, end, value } = selected;
  let replacement, minimum, maximum;
  if (op === "lte") {
    if (
      ![...Object.values(inputs), ...Object.values(limits)].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      )
    )
      throw Error("Expected nonnegative safe integers");
    minimum = Math.max(...Object.values(inputs));
    maximum = Math.max(...Object.values(limits));
    replacement = capacity === undefined ? minimum : capacity;
    if (
      !Number.isSafeInteger(replacement) ||
      replacement < minimum ||
      replacement > maximum
    )
      throw Error("Capacity outside the parent-supported range");
  } else {
    const list = (a) =>
      Array.isArray(a) &&
      a.length <= 500 &&
      a.every((x) => typeof x === "string");
    if (
      !Object.values(limits).every(list) ||
      !Object.values(inputs).every((x) =>
        op === "contains" ? typeof x === "string" : list(x),
      )
    )
      throw Error("Expected lists of strings and string requests");
    replacement = [...new Set([...value, ...Object.values(inputs).flat()])];
    if (replacement.length > 500 || new Set(value).size !== value.length)
      throw Error("Ambiguous or oversized provider list");
  }
  const updated =
    text.slice(0, start) + JSON.stringify(replacement) + text.slice(end);
  const actual = lookup(JSON.parse(updated), pointer);
  const compatible = Object.fromEntries(
    Object.entries(inputs).map(([k, v]) => [
      k,
      op === "contains" ? ops.contains(actual, v) : ops[op](v, actual),
    ]),
  );
  return {
    updated,
    edit: { file, pointer, previous: value, replacement, minimum, maximum },
    compatible,
  };
}

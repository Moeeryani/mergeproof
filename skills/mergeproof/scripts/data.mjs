import { parseDocument } from "./vendor/yaml.mjs";
export function parseData(file, raw) {
  if (!/\.ya?ml$/i.test(file)) return JSON.parse(raw.replace(/^\uFEFF/, ""));
  const doc = parseDocument(raw, {
    logLevel: "silent",
    schema: "core",
    strict: true,
    prettyErrors: false,
  });
  if (doc.errors.length || doc.warnings.length) throw Error("Invalid YAML");
  return doc.toJS({ maxAliasCount: 0 });
}
export function segments(pointer) {
  if (pointer === "") return [];
  if (
    typeof pointer !== "string" ||
    !pointer.startsWith("/") ||
    /~(?![01])/.test(pointer)
  )
    throw Error("Expected JSON pointer");
  return pointer
    .slice(1)
    .split("/")
    .map((k) => k.replaceAll("~1", "/").replaceAll("~0", "~"));
}
// Anchor only unambiguous array records, retaining a normal pointer for display.
export function anchor(obj, side) {
  const selectors = [];
  const keys = segments(side.pointer);
  for (const [at, key] of keys.entries()) {
    const item = obj?.[key];
    if (Array.isArray(obj) && item && typeof item === "object") {
      const field = ["id", "sku", "key", "code"].find(
        (k) =>
          (typeof item[k] === "string" || Number.isSafeInteger(item[k])) &&
          item[k] !== "" &&
          obj.filter((v) => v?.[k] === item[k]).length === 1,
      );
      if (field) selectors.push({ at, field, value: item[field] });
    }
    obj = item;
  }
  return selectors.length ? { ...side, selectors } : side;
}
export function lookup(obj, pointer, selectors = []) {
  const keys = segments(pointer);
  if (
    !Array.isArray(selectors) ||
    selectors.some(
      (s) =>
        !s ||
        !Number.isInteger(s.at) ||
        !/^\d+$/.test(keys[s.at]) ||
        !["id", "sku", "key", "code"].includes(s.field) ||
        !(typeof s.value === "string" || Number.isSafeInteger(s.value)),
    ) ||
    new Set(selectors.map((s) => s.at)).size !== selectors.length
  )
    throw Error("Invalid record selector");
  for (const [at, key] of keys.entries()) {
    const s = selectors.find((s) => s.at === at);
    if (s) {
      if (!Array.isArray(obj)) return undefined;
      const matches = obj.filter((o) => o?.[s.field] === s.value);
      if (matches.length !== 1) return undefined;
      obj = matches[0];
    } else {
      if (
        !obj ||
        typeof obj !== "object" ||
        !Object.hasOwn(obj, key) ||
        (Array.isArray(obj) && !/^(0|[1-9]\d*)$/.test(key))
      )
        return undefined;
      obj = obj[key];
    }
  }
  return obj;
}

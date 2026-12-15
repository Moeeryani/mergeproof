import { createHash } from "node:crypto";
import { posix as path } from "node:path";
import { lookup, ops } from "./rules.mjs";

const pointer = (s) => s.replaceAll("~", "~0").replaceAll("/", "~1");
const normalize = (s) => s.toLowerCase().replace(/[_-]/g, "");
const scalar = (v) => typeof v === "string" || Number.isFinite(v);
const array = (v) =>
  Array.isArray(v) && v.length > 0 && v.length <= 500 && v.every(scalar);
const skip =
  /(^|\/)(?:node_modules|vendor|dist|build|\.git|fixtures|__fixtures__)(\/|$)|(?:^|\/)(?:\.mergeproof|tsconfig[^/]*|openapi[^/]*|swagger[^/]*)\.json$/i;
const keyOf = ({ file, pointer }) => JSON.stringify([file, pointer]);
const signature = ({ op, left, right }) =>
  JSON.stringify([op, keyOf(left), keyOf(right)]);
const endpoint = (file, pointer) => ({ file, pointer });

const pairs = [
  ["charge", "limit", "lte"],
  ["amount", "maxAmount", "lte"],
  ["orderTotal", "creditLimit", "lte"],
  ["quantity", "stock", "lte"],
  ["leaseMs", "timeoutMs", "lte"],
  ["retryDelayMs", "timeoutMs", "lte"],
  ["minPrice", "maxPrice", "lte"],
  ["pageSize", "maxPageSize", "lte"],
  ["currency", "supportedCurrencies", "contains"],
  ["defaultCurrency", "currencies", "contains"],
  ["locale", "supportedLocales", "contains"],
  ["paymentMethod", "paymentMethods", "contains"],
  ["status", "allowedStatuses", "contains"],
  ["requiredFields", "fields", "subset"],
  ["requiredScopes", "scopes", "subset"],
  ["enabledFeatures", "availableFeatures", "subset"],
  ["currency", "settlementCurrency", "equal"],
];
const roles = new Set(pairs.flatMap(([x, y]) => [normalize(x), normalize(y)]));
export function discoverRules(r, { files, read, preload }, history) {
  const refs = {
    base: r.base,
    target: r.target,
    source: r.source,
    candidate: r.tree,
  };
  const touched = new Set([
    ...r.changes,
    ...r.targetChanges,
    ...r.sourceChanges,
  ]);
  const result = (r.discovery = { scanned: 0, skipped: 0, suggestions: [] });
  const names = [...files(r.base)].filter(
    (f) => f.endsWith(".json") && !skip.test(f),
  );
  const priority = (f) =>
    touched.has(f) ? 0 : /(^|\/)package(-lock)?\.json$/.test(f) ? 1 : 2;
  names.sort((a, b) => priority(a) - priority(b));
  if (names.length > 120) {
    result.skipped = names.length - 120;
    names.length = 120;
    r.gaps.push("Discovery limited to 120 base JSON files.");
  }
  preload(r.base, names);
  const parsed = new Map(),
    seen = new Set((r.probes ?? []).map(signature));
  function doc(ref, f) {
    const k = ref + ":" + f;
    if (!parsed.has(k)) {
      let value;
      if (files(ref).has(f)) {
        const raw = read.optional(ref, f);
        try {
          value = JSON.parse(raw);
        } catch {
          if (ref === r.base) result.skipped++;
          else if (raw !== undefined)
            r.gaps.push("Invalid JSON for inferred comparison in " + f);
        }
      }
      parsed.set(k, value);
    }
    return parsed.get(k);
  }
  const value = (ref, e) => lookup(doc(ref, e.file), e.pointer);
  let limited = false;
  function propose(op, left, right, reason) {
    if (!touched.has(left.file) && !touched.has(right.file)) return;
    const sig = signature({ op, left, right });
    if (seen.has(sig) || keyOf(left) === keyOf(right)) return;
    seen.add(sig);
    if (seen.size > 5000) {
      limited = true;
      return;
    }
    const states = {};
    for (const [key, ref] of Object.entries(refs)) {
      const x = value(ref, left),
        y = value(ref, right);
      states[key] =
        x === undefined || y === undefined
          ? "missing"
          : ops[op](x, y)
            ? "pass"
            : "mismatch";
      if ((key === "base" || key === "target") && states[key] !== "pass")
        return;
    }
    if (
      [left, right].every(
        (e) =>
          ops.equal(value(r.base, e), value(r.target, e)) &&
          ops.equal(value(r.target, e), value(r.tree, e)) &&
          ops.equal(value(r.source, e), value(r.base, e)),
      )
    )
      return;
    const id =
      "suggest-" + createHash("sha256").update(sig).digest("hex").slice(0, 12);
    const status =
      states.candidate === "pass"
        ? "consistent"
        : states.source === "pass"
          ? "combined-only"
          : "incoming";
    result.suggestions.push({ id, op, left, right, states, reason, status });
    if (status !== "consistent") {
      r.edges.push({ from: left.file, to: right.file, kind: id });
      r.findings.push({
        level: "review",
        rule: "inferred-" + op,
        id,
        file: left.file,
        states,
        message:
          status +
          " · " +
          left.pointer +
          " " +
          op +
          " " +
          right.file +
          "#" +
          right.pointer +
          " · " +
          reason,
      });
    }
  }
  const groups = new Map(),
    candidates = new Map();
  for (const file of names) {
    const obj = doc(r.base, file);
    if (!obj || typeof obj !== "object") continue;
    result.scanned++;
    if (path.basename(file) === "package.json") {
      const lock = path.join(path.dirname(file), "package-lock.json");
      if (files(r.base).has(lock)) {
        for (const k of [
          "version",
          "name",
          "dependencies",
          "devDependencies",
          "optionalDependencies",
          "peerDependencies",
        ]) {
          const l = endpoint(file, "/" + k);
          if (k === "name" || k === "version")
            propose("equal", l, endpoint(lock, "/" + k), "npm lock metadata");
          propose(
            "equal",
            l,
            endpoint(lock, "/packages//" + k),
            "npm root package mirror",
          );
        }
      }
      continue;
    }
    if (path.basename(file) === "package-lock.json") continue;
    let count = 0;
    function walk(o, ptr, depth) {
      if (!o || typeof o !== "object" || depth > 12 || count >= 4000) return;
      const ref = (k) => endpoint(file, ptr + "/" + pointer(k));
      if (!Array.isArray(o)) {
        const n = (k) => Number.isFinite(o[k]);
        for (const [lo, hi] of [
          ["min", "max"],
          ["minimum", "maximum"],
          ["minLength", "maxLength"],
          ["minItems", "maxItems"],
        ]) {
          if (n(lo) && n(hi))
            propose("lte", ref(lo), ref(hi), "ordered bounds");
          if (n("default") && n(lo))
            propose(
              "lte",
              ref(lo),
              ref("default"),
              "default above lower bound",
            );
          if (n("default") && n(hi))
            propose(
              "lte",
              ref("default"),
              ref(hi),
              "default below upper bound",
            );
        }
        if (scalar(o.default))
          for (const k of ["enum", "options", "allowedValues"])
            if (array(o[k]))
              propose(
                "contains",
                ref(k),
                ref("default"),
                "default belongs to choices",
              );
      }
      for (const [k, v] of Object.entries(o)) {
        if (++count > 4000) {
          if (touched.has(file)) limited = true;
          else result.skipped++;
          break;
        }
        if (typeof v === "object" && !array(v)) {
          walk(v, ref(k).pointer, depth + 1);
          continue;
        }
        if (!(scalar(v) || array(v)) || Array.isArray(o)) continue;
        const name = normalize(k);
        if (
          scalar(v) &&
          v !== "" &&
          (!candidates.has(v) ? candidates.size < 15000 : true)
        ) {
          if (!candidates.has(v)) candidates.set(v, []);
          const bucket = candidates.get(v);
          if (bucket.length < 3) bucket.push(ref(k));
        }
        if (!roles.has(name)) continue;
        if (!groups.has(name)) groups.set(name, []);
        if (groups.get(name).length < 80)
          groups.get(name).push({ e: ref(k), v });
        else if (touched.has(file)) limited = true;
      }
    }
    if (
      touched.has(file) ||
      !/(^|\/)(?:locales|translations|lang|coverage)(\/|$)/.test(file)
    )
      walk(obj, "", 0);
  }
  // Pair only named roles with compatible shapes. Never infer from equal values alone.
  for (const [x, y, op] of pairs) {
    for (const a of groups.get(normalize(x)) ?? [])
      for (const b of groups.get(normalize(y)) ?? []) {
        if (
          a.e.file === b.e.file &&
          path.dirname(a.e.pointer) !== path.dirname(b.e.pointer)
        )
          continue;
        if (op === "lte" && (!Number.isFinite(a.v) || !Number.isFinite(b.v)))
          continue;
        if (op === "contains" && (!array(b.v) || !scalar(a.v))) continue;
        if (op === "subset" && (!array(a.v) || !array(b.v))) continue;
        if (op === "equal" && (!scalar(a.v) || !scalar(b.v))) continue;
        propose(
          op,
          ...(op === "contains" ? [b.e, a.e] : [a.e, b.e]),
          "field roles " + x + " and " + y,
        );
      }
  }
  result.suggestions.sort(
    (a, b) =>
      Number(a.status === "consistent") - Number(b.status === "consistent"),
  );
  // A unique scalar shared by two files is only a seed. Demand repeated
  // matching changes on the first-parent lineage BEFORE looking at the candidate.
  const seeds = [];
  for (const group of candidates.values()) {
    if (group.length !== 2) continue;
    const [l, h] = group;
    if (l.file === h.file || ![l, h].some((e) => touched.has(e.file))) continue;
    if (![l, h].some((e) => value(r.base, e) !== value(r.tree, e))) continue;
    if (seeds.length === 48) {
      limited = true;
      break;
    }
    seeds.push(group);
  }
  if (seeds.length) {
    const refs = history();
    for (const [l, h] of seeds) {
      const distinct = new Set([value(r.base, l)]),
        evidence = [r.base];
      for (const ref of refs) {
        const left = value(ref, l),
          right = value(ref, h);
        if (!scalar(left) || left !== right) break;
        if (!distinct.has(left)) {
          distinct.add(left);
          evidence.push(ref);
        }
      }
      if (distinct.size >= 3) {
        const before = result.suggestions.length;
        propose(
          "equal",
          l,
          h,
          "matching values across " + distinct.size + " historical revisions",
        );
        if (result.suggestions.length > before)
          result.suggestions.at(-1).evidence = evidence;
      }
    }
  }
  if (limited) r.gaps.push("Discovery reached a field or pair limit.");
}

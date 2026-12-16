// Pure predicates over two committed values. No expression evaluation, currency
// exchange, locale-dependent date parsing or floating-point money arithmetic.

import { isDeepStrictEqual as equal } from "node:util";

const record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v) => typeof v === "string" && v.length > 0;
const integer = Number.isSafeInteger;
const natural = (v) => integer(v) && v >= 0;
const range = (v) =>
  record(v) && integer(v.min) && integer(v.max) && v.min <= v.max;
const date = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;

function allowed(table, key, item) {
  return (
    record(table) &&
    text(key) &&
    text(item) &&
    Object.hasOwn(table, key) &&
    Array.isArray(table[key]) &&
    table[key].includes(item)
  );
}

const units = {
  ms: ["time", 1],
  s: ["time", 1000],
  min: ["time", 60000],
  h: ["time", 3600000],
  mg: ["mass", 1],
  g: ["mass", 1000],
  kg: ["mass", 1000000],
  mm: ["length", 1],
  cm: ["length", 10],
  m: ["length", 1000],
  km: ["length", 1000000],
};
function quantityLte(a, b) {
  if (
    ![a, b].every(
      (v) =>
        record(v) &&
        natural(v.value) &&
        text(v.unit) &&
        Object.hasOwn(units, v.unit),
    )
  )
    return false;
  const [dim, x] = units[a.unit],
    [other, y] = units[b.unit];
  return (
    dim === other && BigInt(a.value) * BigInt(x) <= BigInt(b.value) * BigInt(y)
  );
}

function totalLte(order, policy) {
  if (!record(order) || !record(policy)) return false;
  const {
    unitPriceMinor,
    quantity,
    currency,
    discountBps = 0,
    taxBps = 0,
  } = order;
  const { limitMinor, rounding } = policy;
  if (
    ![unitPriceMinor, quantity, discountBps, taxBps, limitMinor].every(
      natural,
    ) ||
    discountBps > 10000 ||
    !text(currency) ||
    !/^[A-Z]{3}$/.test(currency) ||
    currency !== policy.currency ||
    !["down", "up", "half-up", "half-even"].includes(rounding)
  )
    return false;
  // Apply the discount before tax. Round once, at the final minor unit.
  const numerator =
    BigInt(unitPriceMinor) *
    BigInt(quantity) *
    (10000n - BigInt(discountBps)) *
    (10000n + BigInt(taxBps));
  const denominator = 100000000n;
  const whole = numerator / denominator,
    remainder = numerator % denominator;
  const roundUp =
    rounding === "up"
      ? remainder > 0n
      : rounding !== "down" &&
        (2n * remainder > denominator ||
          (2n * remainder === denominator &&
            (rounding === "half-up" || whole % 2n === 1n)));
  return whole + (roundUp ? 1n : 0n) <= BigInt(limitMinor);
}

function defaultFor(value, spec) {
  if (
    !record(spec) ||
    !["string", "number", "integer", "boolean"].includes(spec.type) ||
    typeof spec.nullable !== "boolean" ||
    (spec.enum !== undefined && !Array.isArray(spec.enum)) ||
    [spec.min, spec.max].some(
      (x) =>
        x !== undefined &&
        (!["integer", "number"].includes(spec.type) || !Number.isFinite(x)),
    ) ||
    (spec.min !== undefined && spec.max !== undefined && spec.min > spec.max)
  )
    return false;
  if (value === null) return spec.nullable;
  if (spec.type === "integer" ? !integer(value) : typeof value !== spec.type)
    return false;
  return (
    (typeof value !== "number" || Number.isFinite(value)) &&
    (spec.min === undefined || value >= spec.min) &&
    (spec.max === undefined || value <= spec.max) &&
    (spec.enum === undefined || spec.enum.includes(value))
  );
}

const businessOps = {
  rangeSubset: (a, b) =>
    range(a) && range(b) && b.min <= a.min && a.max <= b.max,
  overlaps: (a, b) =>
    range(a) && range(b) && Math.max(a.min, b.min) <= Math.min(a.max, b.max),
  dateLte: (a, b) => date(a) && date(b) && a <= b,
  transition: (change, table) =>
    record(change) && allowed(table, change.from, change.to),
  authorized: (request, table) =>
    record(request) && allowed(table, request.role, request.action),
  implies: (enabled, available) =>
    typeof enabled === "boolean" &&
    typeof available === "boolean" &&
    (!enabled || available),
  requiredIf: (required, value) =>
    required === false ||
    (required === true && value !== null && value !== undefined),
  defaultFor,
  quantityLte,
  totalLte,
};

export const ops = {
  ...businessOps,
  equal,
  subset: (l, r) =>
    Array.isArray(l) &&
    Array.isArray(r) &&
    l.every((x) => r.some((y) => equal(x, y))),
  contains: (l, r) => Array.isArray(l) && l.some((x) => equal(x, r)),
  lte: (l, r) => Number.isFinite(l) && Number.isFinite(r) && l <= r,
  different: (l, r) => !equal(l, r),
};

// The same relation definitions drive role indexing and proposal generation.
export const businessPairs = [
  ["offeredRange", "acceptedRange", "rangeSubset"],
  ["clientRange", "serverRange", "overlaps"],
  ["startDate", "endDate", "dateLte"],
  ["transition", "allowedTransitions", "transition"],
  ["accessRequest", "permissions", "authorized"],
  ["featureEnabled", "featureAvailable", "implies"],
  ["valueRequired", "configuredValue", "requiredIf"],
  ["defaultValue", "valueSchema", "defaultFor"],
  ["requestedQuantity", "quantityLimit", "quantityLte"],
  ["order", "paymentPolicy", "totalLte"],
];

export function comparison(op, left, right) {
  if (
    left === undefined ||
    (right === undefined && !(op === "requiredIf" && left === false))
  )
    return "missing";
  return ops[op](left, right) ? "pass" : "mismatch";
}

// Fixed price, tax, discount and unit conversions are monotone for
// non-negative quantities. Find the last accepted value up to the observed
// request without multiplying floating point values or scanning the range.
function capacity(op, left, right) {
  const field = op === "totalLte" ? "quantity" : "value";
  if (!record(left) || !natural(left[field])) return;
  const { unitPriceMinor, currency, discountBps, taxBps, unit } = left;
  const passes = (n) =>
    ops[op](
      { unitPriceMinor, currency, discountBps, taxBps, unit, [field]: n },
      right,
    );
  if (!passes(0)) return; // malformed input or incompatible currencies/units
  const requested = left[field];
  let lo = 0,
    hi = requested;
  if (passes(requested)) return requested;
  while (hi - lo > 1) {
    const middle = lo + Math.floor((hi - lo) / 2);
    if (passes(middle)) lo = middle;
    else hi = middle;
  }
  return lo;
}

// A closed interval violates containment iff one of its endpoints is outside.
// Prefer a witness adjacent to an accepted boundary.
export function property(report, id, op, left, right) {
  if (!report.properties) return;
  let offered, accepted;
  if (op === "rangeSubset" && range(left) && range(right)) {
    offered = [left.min, left.max];
    accepted = [right.min, right.max];
  } else if (op === "lte" && integer(left) && integer(right)) {
    offered = [left, left];
    accepted = [Number.MIN_SAFE_INTEGER, right];
  } else if (op === "totalLte" || op === "quantityLte") {
    const limit = capacity(op, left, right);
    if (limit === undefined) return;
    offered = [0, op === "totalLte" ? left.quantity : left.value];
    accepted = [0, limit];
  } else return;
  const [lo, hi] = offered,
    [min, max] = accepted;
  const witness =
    lo < min ? Math.min(hi, min - 1) : hi > max ? Math.max(lo, max + 1) : null;
  report.properties.push({ id, op, offered, accepted, witness });
}

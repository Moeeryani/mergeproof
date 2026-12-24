import { createHash } from "node:crypto";
import { posix as path } from "node:path";
import { paginationConsumer } from "./pagination.mjs";
import { checkCollections } from "./collections.mjs";
import { lookup, anchor, parseData } from "./data.mjs";
import { businessPairs, comparison, ops, property } from "./business.mjs";

const fieldLimit = 8192;
const pointer = (s) => s.replaceAll("~", "~0").replaceAll("/", "~1");
const normalize = (s) => s.toLowerCase().replace(/[_-]/g, "");
const scalar = (v) => typeof v === "string" || Number.isFinite(v);
const array = (v) =>
  Array.isArray(v) && v.length > 0 && v.length <= 500 && v.every(scalar);
const skip =
  /(^|\/)(?:node_modules|vendor|dist|build|\.git|fixtures|__fixtures__)(\/|$)|(?:^|\/)(?:\.mergeproof|tsconfig[^/]*|openapi[^/]*|swagger[^/]*)\.json$/i;
const keyOf = ({ file, pointer, selectors }) =>
  JSON.stringify([file, pointer, selectors]);
const signature = ({ op, left, right }) =>
  JSON.stringify([op, keyOf(left), keyOf(right)]);
const endpoint = (file, pointer) => ({ file, pointer });

// Exact, case-sensitive symbols only. Never convert values or compare
// currency codes as distinct dimensions.
const dimensions = new Map();
for (const group of [
  ["cents", "dollars", "euros", "USD", "EUR", "GBP"],
  ["rows", "items", "pages", "records", "requests"],
  ["mm", "cm", "m", "km", "ft", "in", "yd"],
  ["ms", "s", "seconds", "minutes", "hours"],
  ["mg", "g", "kg", "oz", "lb"],
  ["ml", "mL", "ltr", "L", "fl-oz"],
]) for (const unit of group) dimensions.set(unit, group);
const stableToken = (v) =>
  typeof v === "string" && /^[a-z0-9][a-z0-9._:-]*$/i.test(v) && /[a-z]/i.test(v);

// Preserve existing short identifiers. Hash structured identifiers with sorted
// object keys and ordered arrays. Fall back to the document for values that
// exceed the traversal budget or cannot be represented losslessly as integers.
const digest = (value) => createHash("sha256").update(value).digest("hex");
function identityDigest(value) {
  let remaining = 1024;
  function canonical(v, depth) {
    if (--remaining < 0 || depth > 16) throw Error("Identity limit");
    if (typeof v === "number" && !Number.isSafeInteger(v))
      throw Error("Imprecise identity");
    if (Array.isArray(v)) {
      if (v.length > remaining) throw Error("Identity limit");
      return v.map((item) => canonical(item, depth + 1));
    }
    if (v && typeof v === "object") {
      const keys = Object.keys(v);
      if (keys.length > remaining) throw Error("Identity limit");
      return Object.fromEntries(
        keys.sort().map((key) => [key, canonical(v[key], depth + 1)]),
      );
    }
    return v;
  }
  return { value: digest(JSON.stringify(canonical(value, 0))) };
}

const pairs = [
  ["charge", "limit", "lte", "units"],
  ["amount", "maxAmount", "lte"],
  ["orderTotal", "creditLimit", "lte"],
  ["quantity", "stock", "lte", "sku"],
  ["leaseMs", "timeoutMs", "lte"],
  ["retryDelayMs", "timeoutMs", "lte"],
  ["minPrice", "maxPrice", "lte"],
  ["pageSize", "maxPageSize", "lte", "service"],
  ["currency", "supportedCurrencies", "contains"],
  ["defaultCurrency", "currencies", "contains"],
  ["locale", "supportedLocales", "contains"],
  ["paymentMethod", "paymentMethods", "contains"],
  ["status", "allowedStatuses", "contains"],
  ["requiredFields", "fields", "subset"],
  ["requiredScopes", "scopes", "subset"],
  ["enabledFeatures", "availableFeatures", "subset"],
  ["currency", "settlementCurrency", "equal"],
  ...businessPairs,
];
const businessRoles = new Set(
  businessPairs.flatMap(([x, y]) => [normalize(x), normalize(y)]),
);
const roles = new Set(pairs.flatMap(([x, y]) => [normalize(x), normalize(y)]));
export function discoverRules(r, store, history) {
  const { files, read, preload } = store;
  let consumer;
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
  const eligible = (f) =>
    /\.(json|ya?ml)$/i.test(f) &&
    !skip.test(f) &&
    !/(^|\/)(?:\.github|\.yarn|\.circleci|__snapshots__)(\/|$)|(?:^|\/)(?:openapi|swagger)(?:[.-].*)?\.ya?ml$|(?:^|\/)pnpm-lock\.yaml$/i.test(
      f,
    );
  const inputs = [...touched].filter(eligible);
  if (!inputs.length) return;
  const manifest = (f) => /(^|\/)package(-lock)?\.json$/.test(f);
  const folders = new Set(inputs.filter(manifest).map((f) => path.dirname(f)));
  const general = inputs.some((f) => !manifest(f) && files(r.base).has(f));
  const names = [...files(r.base)].filter(
    (f) =>
      eligible(f) && (manifest(f) ? folders.has(path.dirname(f)) : general),
  );
  const priority = (f) => (touched.has(f) ? 0 : manifest(f) ? 1 : 2);
  names.sort((a, b) => priority(a) - priority(b));
  if (names.length > 5000) {
    result.skipped = names.length - 5000;
    names.length = 5000;
    r.gaps.push("Discovery limited to 5000 base documents.");
  }
  let extraFields = store.expanded && names.length > 350 ? 1000000 : 0;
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
          value = parseData(f, raw);
        } catch {
          if (ref === r.base) {
            result.skipped++;
            if (!files(r.tree).has(f))
              r.gaps.push("Discovery skipped " + f + " in base (removed from candidate): " +
                (raw === undefined ? "unavailable" : "invalid data"));
            const sample = (result.unreadable ??= []);
            sample.push(f);
            (result.skippedFiles ??= []).push({file:f, reason: raw === undefined ? "unavailable" : "invalid data"});
          } else if (raw !== undefined)
            r.gaps.push("Invalid data for inferred comparison in " + f);
        }
      }
      parsed.set(k, value);
    }
    return parsed.get(k);
  }
  checkCollections(r, files, doc, preload, eligible);
  const value = (ref, e) => lookup(doc(ref, e.file), e.pointer, e.selectors);
  let limited = false;
  // Check a sibling of the anchored operand, including after array reorders.
  // Ambiguous names and missing inputs cannot disprove a possible relation.
  const identities = new Map(), documents = new Map();
  function identity(ref, side, field) {
    const ptr = side.pointer.slice(0, side.pointer.lastIndexOf("/") + 1) + field;
    const key = lookup(doc(ref, side.file), ptr, side.selectors);
    if (typeof key === "string" && key.length > 0 && key.length <= 128)
      return key;
    if (key === undefined || Number.isSafeInteger(key)) return key;
    // Never turn a digest into a product token. A structured identifier
    // can invalidate a suppression but cannot exclude a comparison.
    const file = ref + ":" + side.file;
    const id = JSON.stringify([file, ptr, side.selectors]);
    if (!identities.has(id)) {
      try {
        identities.set(id, identityDigest(key));
      } catch {
        if (!documents.has(file))
          documents.set(file, { document: digest(read(ref, side.file)) });
        identities.set(id, documents.get(file));
      }
    }
    return identities.get(id);
  }
  // Only an explicit, stable destination can disambiguate providers.
  // The caller's own service name is never evidence of the destination.
  const truncatedRoles = new Set();
  const groups = new Map(), candidates = new Map();
  const providerCache = new Map();
  // Base indexing cannot see a provider added on a parent. Before using
  // a route to discard a comparison, bound and count every eligible record
  // in each snapshot. Any uncertainty disables the exclusion.
  let providerCounts;
  function countProviders() {
    const counts = [];
    for (const ref of Object.values(refs)) {
      const docs = [...files(ref)].filter((f) => eligible(f) && !manifest(f));
      if (docs.length > 256) return;
      preload(ref, docs);
      const count = new Map();
      let budget = 32768;
      function visit(o, depth) {
        if (!o || typeof o !== "object") return true;
        if (depth > 12) return false;
        for (const key of Object.keys(o)) {
          if (--budget < 0) return false;
          if (normalize(key) === "maxpagesize" && Object.hasOwn(o, "service") &&
              stableToken(o.service)) {
            const service = o.service.toLowerCase();
            count.set(service, (count.get(service) ?? 0) + 1);
          }
          if (!visit(o[key], depth + 1)) return false;
        }
        return true;
      }
      for (const file of docs) {
        if (!store.tree(ref).get(file).mode.startsWith("100")) return;
        const data = doc(ref, file);
        if (data === undefined || !visit(data, 0)) return;
      }
      counts.push(count);
    }
    return counts;
  }
  function uniqueProvider(name) {
    if (!providerCache.has(name)) {
      const matches = [];
      for (const { e } of groups.get("maxpagesize") ?? []) {
        const side = anchor(doc(r.base, e.file), e);
        const names = Object.values(refs).map((ref) => identity(ref, side, "service"));
        if (!names.includes(name)) continue;
        if (!names.every((id) => id === name) ||
            !Object.values(refs).every((ref) => Number.isFinite(value(ref, side)))) {
          providerCache.set(name, null);
          return null;
        }
        matches.push(side);
      }
      providerCounts ??= countProviders() ?? false;
      const unique = matches.length === 1 && providerCounts &&
        providerCounts.every((counts) => counts.get(name.toLowerCase()) === 1);
      providerCache.set(name, unique ? matches[0] : null);
    }
    return providerCache.get(name);
  }
  // Treat a possible code reference as a reason to retain the advisory.
  // Search Git objects only, once per snapshot, using the existing import index.
  let possibleConsumer;
  function hasConsumer() {
    if (possibleConsumer === undefined) {
      const paths = new Set(["pagesize", "maxpagesize"].flatMap((role) =>
        groups.get(role).map(({ e }) => e.file)));
      possibleConsumer = [...new Set(Object.values(refs))].some((ref) => {
        const scripts = [...files(ref)].filter((f) => /\.(?:[cm]?[jt]sx?|py|php)$/i.test(f));
        return scripts.length > 0 && read.importers(ref, paths, scripts, "configuration").length > 0;
      });
    }
    return possibleConsumer;
  }

  // A whole placeholder may refer to a literal in this same record only.
  // Never read process.env, run a shell or follow arbitrary substitutions.
  function configuredAddress(ref, side, variable) {
    const ptr = side.pointer.slice(0, side.pointer.lastIndexOf("/") + 1);
    const env = lookup(doc(ref, side.file), ptr + "environment", side.selectors);
    if (!env || typeof env !== "object" || Array.isArray(env)) return;
    const get = (name) => Object.hasOwn(env, name) ? env[name] : undefined;
    const address = get(variable);
    if (typeof address !== "string" || address.length > 128) return;
    const match = /^(?:https?:\/\/)?([a-z][a-z0-9-]*):(?:(\d{1,5})|\$\{([A-Z_][A-Z0-9_]*)\})$/.exec(address);
    if (!match) return;
    const port = match[2] ?? get(match[3]);
    if (typeof port === "string" && /^[1-9]\d{0,4}$/.test(port))
      return match[1] + ":" + port;
  }

  // Require one stable, literal DNS label and matching TCP port.
  function addressRoute(addresses) {
    const [first] = addresses;
    if (typeof first !== "string" || !addresses.every((x) => x === first)) return;
    const match = /^([a-z](?:[a-z0-9-]{0,61}[a-z0-9])?):([1-9]\d{0,4})$/.exec(first);
    if (!match || Number(match[2]) > 65535) return;
    const provider = uniqueProvider(match[1]);
    if (provider && Object.values(refs).every((ref) =>
      identity(ref, provider, "servicePort") === Number(match[2]))) return match[1];
  }

  // Only credit a comparison when its actual input changed against the target.
  // A metadata-only edit in the same file must not inherit coverage.
  function recordIdentityCheck(kind, left, right, destination) {
    const changed = [left, right].filter(side => r.changes.includes(side.file) &&
      !ops.equal(value(r.target, side), value(r.tree, side)));
    if (changed.length) (result.identityChecks ??= []).push({ kind, left, right, destination, changed });
  }

  function propose(op, left, right, reason, field) {
    if (!touched.has(left.file) && !touched.has(right.file)) return;
    left = anchor(doc(r.base, left.file), left);
    right = anchor(doc(r.base, right.file), right);
    const sig = signature({ op, left, right });
    if (seen.has(sig) || keyOf(left) === keyOf(right)) return;
    seen.add(sig);
    if (seen.size > 5000) {
      limited = true;
      return;
    }
    const states = {};
    let numeric = true;
    for (const [key, ref] of Object.entries(refs)) {
      const x = value(ref, left),
        y = value(ref, right);
      if (field && !(Number.isFinite(x) && Number.isFinite(y))) numeric = false;
      states[key] = comparison(op, x, y);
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
    // Keep policy deduplication endpoint-based. Only the suggestion ID and
    // consequently its suppression fingerprint depend on record identity.
    let identityKey = sig, unverified = false;
    if (field === "units" && left.file !== right.file) {
      // Compare dimensions only when metadata explicitly names the operand.
      // A generic record "unit" may belong to a completely different value.
      const units = Object.values(refs).map((ref) => [
        identity(ref, left, "chargeUnit"), identity(ref, right, "limitUnit"),
      ]);
      const [[charge, limit]] = units;
      if (numeric && dimensions.has(charge) && dimensions.has(limit) &&
          dimensions.get(charge) !== dimensions.get(limit) &&
          units.every(([x, y]) => x === charge && y === limit)) return;
      if (units.some(([x, y]) => x !== undefined || y !== undefined))
        identityKey = JSON.stringify([sig, field, units]);
    } else if (field && left.file !== right.file) {
      const keys = Object.values(refs).map((ref) => [
        identity(ref, left, field),
        identity(ref, right, field),
      ]);
      // Distinct SKUs identify different products. Distinct service names
      // can identify the two ends of the very same request.
      const [[a, b]] = keys;
      if (
        field === "sku" &&
        numeric &&
        stableToken(a) &&
        stableToken(b) &&
        keys.every(([x, y]) => x === a && y === b)
      ) {
        if (a.toLowerCase() !== b.toLowerCase()) {
          recordIdentityCheck("distinct-sku", left, right);
          return;
        }
        // A consistent comparison is evidence only for the exact same product.
        // Keep the normal suggestion and mismatch path intact.
        if (a === b && !limited && !result.skipped &&
            !truncatedRoles.has("quantity") && !truncatedRoles.has("stock") &&
            Object.values(states).every(state => state === "pass") &&
            Object.values(refs).every(ref => [left, right].every(side => {
              const n = value(ref, side);
              return Number.isSafeInteger(n) && n >= 0;
            })))
          recordIdentityCheck("matched-sku", left, right);
      }
      if (field === "service") {
        const fields = (side, key) => Object.values(refs).map((ref) => identity(ref, side, key));
        const routes = fields(left, "targetService");
        const addresses = fields(left, "targetAddress");
        const ports = fields(right, "servicePort");
        const present = (values) => values.some((v) => v !== undefined);
        const variable = typeof addresses[0] === "string" &&
          /^\$\{([A-Z_][A-Z0-9_]*)\}$/.exec(addresses[0])?.[1];
        const configured = addresses.some((v) => typeof v === "string" && v.includes("${"));
        const bindings = configured ? fields(left, "environment") : [];
        if (configured)
          identityKey = JSON.stringify([sig, field, keys, routes, addresses, ports, bindings]);
        else if (present(addresses) || present(ports))
          identityKey = JSON.stringify([sig, field, keys, routes, addresses, ports]);
        else if (present(routes))
          identityKey = JSON.stringify([sig, field, keys, routes]);
        const indexed = numeric && !limited && !result.skipped &&
          !truncatedRoles.has("maxpagesize") && !truncatedRoles.has("pagesize");
        let address;
        if (indexed && present(addresses)) {
          if (variable && addresses.every((v) => v === addresses[0]) &&
              left.pointer === "/pageSize" && right.pointer === "/maxPageSize" &&
              keys.every(([caller]) => caller === a) &&
              bindings.every((env) => env?.value && env.value === bindings[0]?.value) &&
              !hasConsumer()) {
            address = addressRoute(Object.values(refs).map((ref) =>
              configuredAddress(ref, left, variable)));
          } else if (!configured) address = addressRoute(addresses);
        }
        const route = present(routes) ? routes[0] : address;
        const consistent = (!present(addresses) || (address !== undefined && address === route)) &&
          (!present(routes) || routes.every((dest) => dest === route));
        if (indexed && stableToken(b) && keys.every(([, provider]) => provider === b)) {
          if (consistent && stableToken(route)) {
            const provider = uniqueProvider(route);
            if (provider && provider.file !== left.file &&
                ops.lte(value(r.base, left), value(r.base, provider))) {
              if (route.toLowerCase() !== b.toLowerCase() && !hasConsumer()) {
                // Excluding billing is insufficient. Check the actual destination.
                if (Object.values(refs).every(ref => ops.lte(value(ref, left), value(ref, provider))))
                  recordIdentityCheck("verified-destination", left, right, provider);
                return;
              }
              if (route === b) {
                if (!address) reason += " Â· explicit targetService matches provider";
                else if (variable) reason += " Â· configured targetAddress matches service and port";
                else reason += " Â· targetAddress matches service and port";
              }
            }
          } else if (!present(routes) && !present(addresses) &&
              stableToken(a) && a.toLowerCase() !== b.toLowerCase() &&
              keys.every(([caller]) => caller === a) &&
              !left.pointer.slice(1).includes("/") && !right.pointer.slice(1).includes("/") &&
              groups.get("maxpagesize").length === 1 && !hasConsumer()) {
            // Distinct service owners alone prove neither a hard relationship
            // nor independence. Preserve the arithmetic, withhold the rule.
            unverified = true;
            reason += " Â· unverified cross-service route";
          }
        }
        if (indexed && consistent &&
            left.pointer === "/pageSize" && right.pointer === "/maxPageSize" &&
            keys.every(([x, y]) => x === a && y === b) &&
            (route === undefined || (stableToken(route) && route === b))) {
          consumer ??= paginationConsumer(Object.values(refs), store) ?? false;
          if (consumer.request === left.file && consumer.provider === right.file) {
            result.paginationConsumer = {
              request: left.file, provider: right.file, kind: consumer.kind,
            };
            if (consumer.kind === "cap") return;
            if (consumer.kind === "same-service" && !present(routes) &&
                !present(addresses) && !present(ports) && stableToken(a) && stableToken(b)) {
              if (a.toLowerCase() !== b.toLowerCase()) return;
              if (a === b) reason += " Â· consumer checks matching service identities";
            }
          }
        }
        reason += " Â· check whether the provider rejects or caps oversized requests";
      }
      if (identityKey === sig && keys.some(([x, y]) => x !== undefined || y !== undefined))
        identityKey = JSON.stringify([sig, field, keys]);
    }
    const id =
      "suggest-" +
      createHash("sha256").update(identityKey).digest("hex").slice(0, 12);
    const status =
      states.candidate === "pass"
        ? "consistent"
        : states.source === "pass"
          ? "combined-only"
          : "incoming";
    if (unverified) {
      result.suggestions.push({ id, op, left, right, states, reason, status, unverified });
      if (status !== "consistent")
        r.gaps.push("Unverified pagination route from " + left.file + "#" + left.pointer +
          " to " + right.file + "#" + right.pointer +
          ". Confirm the destination and whether the server rejects or caps the request.");
      return;
    }
    if (r.properties)
      property(r, id, op, value(r.tree, left), value(r.tree, right));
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
          " Â· " +
          left.pointer +
          " " +
          op +
          " " +
          right.file +
          "#" +
          right.pointer +
          " Â· " +
          reason,
      });
    }
  }
  for (const file of names) {
    const obj = doc(r.base, file);
    if (!obj || typeof obj !== "object") continue;
    result.scanned++;
    if (path.basename(file) === "package.json") {
      const lock = path.join(path.dirname(file), "package-lock.json");
      // A removed package no longer has a mirror to compare. Keep the
      // manifest warning and retain field evidence for one-sided deletions.
      if (
        [file, lock].every(
          (f) =>
            !files(r.source).has(f) &&
            !files(r.tree).has(f) &&
            !r.targetChanges.includes(f),
        )
      )
        continue;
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
    let count = 0, truncated = false;
    function walk(o, ptr, depth) {
      if (!o || typeof o !== "object" || depth > 12 || truncated) return;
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
        if (truncated) break;
        if (++count > fieldLimit && (count > 131072 || extraFields-- <= 0)) {
          (result.skippedFiles ??= []).push({file, reason:"field limit"});
          truncated = true;
          if (touched.has(file)) limited = true;
          else result.skipped++;
          break;
        }
        const name = normalize(k);
        // Index the whole record (including nulls and flags) before walking
        // inside it. History seeds still require scalar values.
        if (
          !Array.isArray(o) &&
          roles.has(name) &&
          (businessRoles.has(name) || scalar(v) || array(v))
        ) {
          if (!groups.has(name)) groups.set(name, []);
          if (groups.get(name).length < 80)
            groups.get(name).push({ e: ref(k), v });
          else truncatedRoles.add(name);
        }
        if (typeof v === "object" && !array(v)) {
          walk(v, ref(k).pointer, depth + 1);
          continue;
        }
        if (!(scalar(v) || array(v)) || Array.isArray(o)) continue;
        if (
          scalar(v) &&
          v !== "" &&
          (!candidates.has(v) ? candidates.size < 15000 : true)
        ) {
          if (!candidates.has(v)) candidates.set(v, []);
          const bucket = candidates.get(v);
          if (bucket.length < 3) bucket.push(ref(k));
        }
      }
    }
    if (
      touched.has(file) ||
      !/(^|\/)(?:locales|translations|lang|coverage)(\/|$)/.test(file)
    )
      walk(obj, "", 0);
  }
  // Pair only named roles with compatible shapes. Never infer from equal values alone.
  for (const [x, y, op, field] of pairs) {
    // A lone role cannot form a contract. Report truncation only when
    // there is a counterpart and the pair could include a changed file.
    const left = normalize(x),
      right = normalize(y);
    if (!groups.has(left) || !groups.has(right)) continue;
    if (
      (truncatedRoles.has(left) || truncatedRoles.has(right)) &&
      [left, right].some((name) =>
        groups.get(name).some((item) => touched.has(item.e.file)),
      )
    )
      limited = true;
    for (const a of groups.get(normalize(x)) ?? [])
      for (const b of groups.get(normalize(y)) ?? []) {
        if (
          a.e.file === b.e.file &&
          path.dirname(a.e.pointer) !== path.dirname(b.e.pointer)
        )
          continue;
        // Avoid spending the signature budget on unrelated records with
        // common field names such as order or permissions.
        if (businessRoles.has(left) && !ops[op](a.v, b.v)) continue;
        if (op === "lte" && (!Number.isFinite(a.v) || !Number.isFinite(b.v)))
          continue;
        if (op === "contains" && (!array(b.v) || !scalar(a.v))) continue;
        if (op === "subset" && (!array(a.v) || !array(b.v))) continue;
        if (op === "equal" && (!scalar(a.v) || !scalar(b.v))) continue;
        propose(
          op,
          ...(op === "contains" ? [b.e, a.e] : [a.e, b.e]),
          "field roles " + x + " and " + y,
          field,
        );
      }
  }
  // A unique scalar shared by two files is only a seed. Demand repeated
  // matching changes on the first-parent lineage BEFORE looking at the candidate.
  const seeds = [];
  for (const group of candidates.values()) {
    if (group.length !== 2) continue;
    const [l, h] = group.map((e) => anchor(doc(r.base, e.file), e));
    if (l.file === h.file || ![l, h].some((e) => touched.has(e.file))) continue;
    if (![l, h].some((e) => value(r.base, e) !== value(r.tree, e))) continue;
    if (seeds.length === 256) {
      r.gaps.push("Historical inference limited to 256 seed pairs.");
      break;
    }
    seeds.push([l, h]);
  }
  if (seeds.length) {
    const refs = history();
    // Batch first access per revision. The snapshot reader enforces its
    // shared byte limit across current and historical data.
    const pending = new Set(refs);
    const paths = [...new Set(seeds.flat().map((e) => e.file))];
    for (const [l, h] of seeds) {
      const distinct = new Set([value(r.base, l)]),
        evidence = [r.base];
      for (const ref of refs) {
        if (seeds.length > 48 && pending.delete(ref)) preload(ref, paths);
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
  result.suggestions.sort(
    (a, b) =>
      Number(a.status === "consistent") - Number(b.status === "consistent"),
  );
  if (limited) r.gaps.push("Discovery reached a field or pair limit.");
}

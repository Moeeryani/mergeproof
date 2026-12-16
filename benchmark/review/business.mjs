// The oracle reads actual merged documents and evaluates the fixture application's
// own acceptance conditions. No inferred rule or audit output supplies a label.
import assert from "node:assert/strict";
import { repo } from "../fixtures.mjs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";

const results = {};
const policies = {
  checkout: (a,b) => a.charge <= b.limit,
  reservation: (a,b) => b.stock - a.quantity >= 0,
  payment: (a,b) => b.paymentMethods.includes(a.paymentMethod),
  language: (a,b) => b.supportedLocales.includes(a.locale),
  access: (a,b) => a.requiredScopes.every(x => b.scopes.includes(x)),
  features: (a,b) => a.enabledFeatures.every(x => b.availableFeatures.includes(x)),
};
for (let i = 0; i < 24; i++) {
  const f = repo();
  try {
    const n = 3 + i * 11;
    const old = ["old", "new", "other"];
    const kept = flag => flag ? ["old", "other"] : ["new", "old"];
    const left = {
      checkout: { charge: n }, reservation: { quantity: n },
      payment: { paymentMethod: "old" }, language: { locale: "old" },
      access: { requiredScopes: ["old"] }, features: { enabledFeatures: ["old"] },
    };
    const right = {
      checkout: { limit: n + 10 }, reservation: { stock: n + 10 },
      payment: { paymentMethods: old }, language: { supportedLocales: old },
      access: { scopes: old }, features: { availableFeatures: old },
    };
    const updated = {
      checkout: { charge: n + 5 }, reservation: { quantity: n + 3 },
      payment: { paymentMethod: "new" }, language: { locale: "new" },
      access: { requiredScopes: ["new", "old"] }, features: { enabledFeatures: ["new"] },
    };
    const restrictions = {
      checkout: { limit: n + (i % 2 ? 4 : 5) },
      reservation: { stock: n + (i % 2 ? 3 : 2) },
      payment: { paymentMethods: kept(i % 2) }, language: { supportedLocales: kept(!(i % 2)) },
      access: { scopes: kept(i % 2) }, features: { availableFeatures: kept(!(i % 2)) },
    };
    const side = (obj, suffix) => Object.fromEntries(Object.entries(obj)
      .map(([k,v]) => [k + "/" + suffix + ".json", v]));
    const a = side(updated, "request"), b = side(restrictions, "provider");
    f.branches({ ...side(left, "request"), ...side(right, "provider") },
      ...(i % 4 < 2 ? [a,b] : [b,a]));
    const base = f.git("merge-base", "main", "feature");
    f.git("merge", "--no-edit", "feature");
    const read = (rev, key, file) => JSON.parse(f.git("show", rev + ":" + key + "/" + file + ".json"));
    const predictions = new Set();
    const r = audit("feature", "HEAD^1", { cwd: f.cwd, deep: true });
    assert.equal(r.tree, f.git("rev-parse", "HEAD^{tree}"));
    assert.deepEqual(r.gaps, []);
    for (const finding of r.findings) {
      assert.match(finding.message, /^combined-only /);
      const name = finding.file.split("/")[0];
      assert.ok(Object.hasOwn(policies, name) && !predictions.has(name));
      predictions.add(name);
    }
    for (const [key, check] of Object.entries(policies)) {
      const accepts = rev => check(read(rev, key, "request"), read(rev, key, "provider"));
      for (const rev of [base, "HEAD^1", "HEAD^2"]) assert.ok(accepts(rev));
      const expected = !accepts("HEAD"), found = predictions.has(key);
      const counts = results[key] ??= { TP: 0, FP: 0, TN: 0, FN: 0 };
      counts[(expected === found ? "T" : "F") + (found ? "P" : "N")]++;
    }
  } finally {
    f.close();
  }
}
console.log(JSON.stringify(results, null, 2));
for (const counts of Object.values(results))
  assert.deepEqual(counts, { TP: 12, TN: 12, FP: 0, FN: 0 });

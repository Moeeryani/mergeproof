import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";
import { audit, evaluate, scan } from "../skills/mergeproof/scripts/audit.mjs";

const request = (pageSize, extra) => ({
  "settings.yml": JSON.stringify({ service: "store", pageSize, ...extra }),
});
const result = (maxPageSize, extra) => ({
  "capacity.json": { service: "items", maxPageSize, ...extra },
});
function pair(t, { client, provider, other, next = client, changed = provider } = {}) {
  const f = repo();
  t.after(f.close);
  f.branches(
    { ...request(4, client), ...result(30, provider), ...other },
    request(13, next), result(12, changed),
  );
  return f.cwd;
}
const review = (cwd, from = "feature", to = "main") =>
  audit(from, to, { cwd, deep: true, evidence: true, counterexamples: true });

test("a possible external caller retains the mismatch and a coverage gap in both directions", async (t) => {
  const cwd = pair(t);
  for (const r of [review(cwd), review(cwd, "main", "feature"),
    await scan("feature", "main", { cwd })]) {
    assert.equal(r.verdict, "INCOMPLETE");
    assert.equal(r.decision.coverage.complete, false);
    assert.deepEqual(r.findings, []);
    const [item] = r.discovery.suggestions;
    assert.equal(item.unverified, true);
    assert.deepEqual(item.states, {
      base: "pass", target: "pass", source: "pass", candidate: "mismatch",
    });
    assert.match(r.gaps.join(" "), /settings.yml#\/pageSize.*capacity.json#\/maxPageSize/);
    assert.equal(evaluate(r, { blockOnReview: true }).verdict, "INCOMPLETE");
    assert(!r.properties?.length);
  }
  const cli = fileURLToPath(new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url));
  const p = spawnSync(process.execPath,
    [cli, "audit", "feature", "main", "--deep", "--evidence", "--suggest", "rules.json"],
    { cwd, encoding: "utf8" });
  assert.equal(p.status, 3, p.stderr);
  assert.match(p.stdout, /Unverified pagination route/);
  assert.deepEqual(JSON.parse(readFileSync(cwd + "/rules.json")), { rules: [] });
});

test("hard policy, explicit destinations and possible consumers retain real cross-service violations", (t) => {
  for (const options of [
    { client: { targetService: "items" } },
    { client: { targetAddress: "items:8080" }, provider: { servicePort: 8080 } },
    { other: { "app.ts": 'import limits from "./capacity.json";' } },
    { provider: { service: "other" }, changed: { service: "items" } },
    { client: { service: "ITEMS" } },
  ]) {
    const r = review(pair(t, options));
    assert.equal(r.verdict, "REVIEW");
    assert.equal(r.findings[0].rule, "inferred-lte");
    assert.equal(evaluate(r, { blockOnReview: true }).verdict, "BLOCK");
  }
  const rule = { id: "remote", op: "lte",
    left: { file: "settings.yml", pointer: "/pageSize" },
    right: { file: "capacity.json", pointer: "/maxPageSize" } };
  const hard = review(pair(t, { other: { ".mergeproof.json": { rules: [rule] } } }));
  assert.equal(hard.verdict, "BLOCK");
  assert.equal(hard.findings[0].rule, "remote");
});

test("an address needs one stable service with its exact port before excluding a provider", async (t) => {
  const client = { targetAddress: "books:9090" };
  const books = { service: "books", servicePort: 9090, maxPageSize: 20 };
  const other = { "library.json": books };
  const cwd = pair(t, { client, other });
  for (const r of [review(cwd), await scan("feature", "main", { cwd })]) {
    assert.equal(r.verdict, "PASS");
    assert.deepEqual(r.discovery.suggestions.map((s) => s.right.file), ["library.json"]);
    assert.match(r.discovery.suggestions[0].reason, /targetAddress/);
  }
  for (const variation of [
    { next: { targetAddress: "items:9090" } },
    { client: { ...client, targetService: "items" } },
    { other: { ...other, "duplicate.json": books } },
    { other: { "library.json": { ...books, servicePort: "9090" } } },
    ...["books:9080", "books:0", "books:65536", "books:09090", "books:9090/path",
      "books:9090@items", "https://books:9090", null].map((targetAddress) => ({ client: { targetAddress } })),
  ]) {
    const r = review(pair(t, { client, other, ...variation }));
    assert.equal(r.verdict, "REVIEW", JSON.stringify(variation));
    assert.equal(r.findings[0].file, "settings.yml");
  }
});

test("changing service address or port invalidates suppression without leaking the address", (t) => {
  const routed = (port, dest) => review(pair(t, {
    client: { targetAddress: dest }, provider: { servicePort: port },
  }));
  const first = routed(53, "items:53");
  const suppress = [first.decision.signals[0].fingerprint];
  assert.equal(evaluate(first, { suppress }).verdict, "PASS");
  for (const r of [routed(54, "items:53"), routed(53, "private.invalid:53")]) {
    assert.equal(evaluate(r, { suppress }).verdict, "REVIEW");
    assert(!JSON.stringify([r.findings, r.discovery]).includes("private.invalid"));
  }
});

test("a standalone cap cannot override contradictory address or port evidence", (t) => {
  for (const [address, expected] of [["items:80", "PASS"], ["items:81", "REVIEW"],
    ["unknown:80", "REVIEW"], ["items:80/path", "REVIEW"]]) {
    const f = repo();
    t.after(f.close);
    const client = (pageSize) => ({
      "client.json": { pageSize, service: "web", targetAddress: address },
    });
    const server = (maxPageSize) => result(maxPageSize, { servicePort: 80 });
    f.branches({
      ...client(1), ...server(20),
      "consumer.mjs": 'import x from "./client.json"; import y from "./capacity.json";' +
        'export default Math.min(x.pageSize, y.maxPageSize);',
    }, client(13), server(12));
    assert.equal(review(f.cwd).verdict, expected);
  }
});

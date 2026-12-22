import assert from "node:assert/strict";
import test from "node:test";
import { repo } from "../benchmark/fixtures.mjs";
import { audit, scan } from "../skills/mergeproof/scripts/audit.mjs";

const imports = 'import q from "./query.json"; import p from "./provider.json";\n';
const assignment = 'let n = q.pageSize; if (n > p.maxPageSize) n = p.maxPageSize; export default n;';
const conditional = 'export default q.pageSize > p.maxPageSize ? p.maxPageSize : q.pageSize;';
function fixture(t, { body, client, other, edit, incoming } = {}) {
  const f = repo();
  t.after(f.close);
  const request = (pageSize) => ({ "query.json": { service: "app", pageSize, ...client } });
  const provider = (maxPageSize) => ({ "provider.json": { service: "api", maxPageSize } });
  const module = body ? { "handler.mjs": imports + body } : {};
  f.branches({ ...request(10), ...provider(120), ...module, ...other },
    { ...request(100), ...edit }, { ...provider(20), ...incoming });
  return f.cwd;
}
const review = (cwd, a = "main", b = "feature") => audit(a, b, { cwd, evidence: true, deep: true });

test("a standalone assignment or conditional can prove exact clipping in either order", async (t) => {
  for (const body of [assignment, assignment.replace("n = p.maxPageSize;", "{ n = p.maxPageSize; }"),
    conditional, conditional.replace("default", "const clipped =")]) {
    const cwd = fixture(t, { body });
    for (const r of [review(cwd), review(cwd, "feature", "main"), await scan("feature", "main", { cwd })]) {
      assert.equal(r.verdict, "PASS", JSON.stringify([r.gaps, r.findings]));
      assert.deepEqual(r.discovery.suggestions, []);
    }
  }
});

test("partial caps, wrong exports, extra uses and changed consumers retain the comparison", (t) => {
  for (const body of [
    assignment.replace(">", "<"), assignment.replace("n >", "q.pageSize >"),
    assignment.replace("n = p.", "n += p."), assignment.replace("n = p.", "n = q."),
    assignment.replace("default n", "default q.pageSize"), assignment.replace("let", "const"),
    assignment.replace("q.pageSize", "q.other"), assignment.replace("n = p.maxPageSize;", "throw Error();"),
    assignment + "log(q.pageSize);", conditional.replace(">", "<"),
    conditional.replace(": q.pageSize", ": q.other"), conditional.replace("? p.", "? q."),
    conditional.replace("p.maxPageSize :", "q.pageSize :"),
  ]) {
    const r = review(fixture(t, { body }));
    assert(r.findings.some((hit) => hit.rule === "inferred-lte"), body);
  }
  for (const options of [
    { edit: { "handler.mjs": imports + assignment + "\n" } },
    { other: { "second.js": imports + "export default q.pageSize;" } },
    { client: { targetService: "unrelated" } },
  ]) assert.equal(review(fixture(t, { body: assignment, ...options })).verdict, "REVIEW");
});

test("strict reversed service equality must bind both matching operands", (t) => {
  const body = 'if (p.service === q.service && q.pageSize > p.maxPageSize) throw Error();';
  assert.equal(review(fixture(t, { body })).verdict, "PASS");
  assert.equal(review(fixture(t, { body, client: { service: "api" } })).verdict, "REVIEW");
  assert.equal(review(fixture(t, { body: body.replace("q.service", "p.service") })).verdict, "REVIEW");
});

test("a declared hard limit takes priority over a conditional or assignment", (t) => {
  const rule = { id: "hard", op: "lte", left: { file: "query.json", pointer: "/pageSize" },
    right: { file: "provider.json", pointer: "/maxPageSize" } };
  for (const body of [assignment, conditional]) {
    const r = review(fixture(t, { body, other: { ".mergeproof.json": { rules: [rule] } } }));
    assert.equal(r.verdict, "BLOCK");
    assert.equal(r.findings[0].rule, "hard");
  }
});

const catalog = { service: "catalog", maxPageSize: 200, servicePort: 80 };
const other = { "catalog.json": catalog };
test("provider uniqueness includes additions, nested duplicates and case collisions in either parent", async (t) => {
  for (const client of [{ targetService: "catalog" }, { targetAddress: "catalog:80" },
    { targetAddress: "${API}", environment: { API: "catalog:80" } }]) {
    assert.equal(review(fixture(t, { client, other })).verdict, "PASS");
    for (const options of [
      { edit: { "new.json": catalog } },
      { incoming: { "new.json": { services: [{ ...catalog, service: "CATALOG" }] } } },
      { incoming: { "catalog.json": { ...catalog, another: { ...catalog, maxPageSize: 5 } } } },
    ]) {
      const cwd = fixture(t, { client, other, ...options });
      for (const r of [review(cwd), review(cwd, "feature", "main"), await scan("feature", "main", { cwd })]) {
        assert.equal(r.verdict, "REVIEW");
        assert(r.findings.some((h) => h.rule === "inferred-lte"));
      }
    }
  }
});

test("routing metadata cannot dismiss a potential consumer of another provider", (t) => {
  const body = "if (q.pageSize > p.maxPageSize) throw Error();";
  for (const client of [{ targetService: "catalog" }, { targetAddress: "catalog:80" }]) {
    const r = review(fixture(t, { client, other, body }));
    assert.equal(r.verdict, "REVIEW");
    assert(r.findings.some((h) => h.rule === "inferred-lte"));
  }
});

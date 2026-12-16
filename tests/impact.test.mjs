import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
import { html } from "../skills/mergeproof/scripts/report.mjs";
import { dot, sarif } from "../skills/mergeproof/scripts/outputs.mjs";

function branches(t, base, target, source) {
  const f = repo();
  t.after(f.close);
  f.branches(base, target, source);
  const scan = (opts = {}) =>
    audit("feature", "main", {
      cwd: f.cwd,
      evidence: true,
      impact: true,
      ...opts,
    });
  return { ...f, scan };
}
function edge(r, from, kind, to) {
  assert(
    r.edges.some((e) => e.from === from && e.kind === kind && e.to === to),
    JSON.stringify({ from, kind, to, edges: r.edges }),
  );
}
const finding = (r, rule, text) =>
  r.findings.find((x) => x.rule === rule && x.message.includes(text));
function combined(r, rule, text) {
  const item = finding(r, rule, text);
  assert(item, JSON.stringify(r.findings));
  assert.deepEqual(item.states, {
    base: "pass",
    target: "pass",
    source: "pass",
    candidate: "fail",
  });
  assert.equal(item.origin, "combined-only");
  const signal = r.decision.signals.find((s) =>
    s.indices.includes(r.findings.indexOf(item)),
  );
  assert.equal(signal.attribution, "merge-induced");
  assert.equal(signal.severity, "warning");
}

const db = {
  "web.ts": 'fetch("/users/10?token=secret")',
  "server.py":
    'from fastapi import FastAPI\napp=FastAPI()\n@app.get("/users/{id}")\ndef read(id):\n return cursor.execute("SELECT id, email FROM users")',
  "db/001.sql": "CREATE TABLE users (id INTEGER, email TEXT);",
};
test("impact traverses an unchanged TypeScript client and FastAPI handler to a SQL migration", (t) => {
  const f = branches(
    t,
    db,
    {},
    { "db/002.sql": "ALTER TABLE users RENAME COLUMN email TO contact;" },
  );
  const r = f.scan();
  assert.deepEqual(r.gaps, []);
  edge(r, "web.ts", "rest", "server.py");
  edge(r, "server.py", "sql", "db/002.sql");
  edge(r, "db/002.sql", "migration", "db/001.sql");
  assert.deepEqual(r.impact.affected, ["server.py", "web.ts"]);
  assert(finding(r, "contract-mismatch", "missing email"));
  assert.equal(r.verdict, "REVIEW");
  assert(!JSON.stringify(r).includes("token=secret"));
  assert.match(dot(r), /rest · GET \/users\/10/);
  assert.match(html(r), /Impact explorer/);
  assert(
    sarif(r).runs[0].results.some((x) => x.ruleId === "contract-mismatch"),
  );
  assert.equal(f.scan({ impact: false, deep: true }).impact, undefined);
});

test("Prisma maps tables and fields, compares selected properties and reads env keys", (t) => {
  const schema = (field) =>
    'datasource db {\n provider = "postgresql"\n url = env("DB_URL")\n}\nmodel User {\n id Int @id\n ' +
    field +
    ' String @map("email")\n @@map("users")\n}';
  const f = branches(
    t,
    {
      "schema.prisma": schema("contact"),
      "db.sql": db["db/001.sql"],
      ".env.example": "DB_URL=superSecret123",
      "client.ts": "",
    },
    { "client.ts": "prisma.user.findMany({select:{contact:true}})" },
    { "schema.prisma": schema("address") },
  );
  const r = f.scan();
  assert.deepEqual(r.gaps, []);
  edge(r, "client.ts", "prisma", "schema.prisma");
  edge(r, "schema.prisma", "sql", "db.sql");
  edge(r, "schema.prisma", "env", ".env.example");
  combined(r, "contract-mismatch", "missing contact");
  assert(finding(r, "contract-drift", "possible rename contact → address"));
  assert(!JSON.stringify(r).includes("superSecret123"));
});

test("TypeScript imports, renames, literal writes, type changes and enum remapping", (t) => {
  const client =
    'import type {User} from "./model"; import {read,Status} from "./model"; const u:User={id:3,name:"Kai",unknown:0}; read(); console.log(Status.Active)';
  const f = branches(
    t,
    {
      "model.ts":
        "export interface User { id: number; name: string; unknown?:number }\nexport enum Status {Active=1}\nexport function read(){}",
      "view.ts": "",
    },
    { "view.ts": client },
    {
      "model.ts":
        "export interface User {id:string; title:string}\nexport enum Status {Active=2}\nexport function load(){}",
    },
  );
  const r = f.scan();
  edge(r, "view.ts", "interface", "model.ts");
  combined(r, "contract-mismatch", "extra unknown");
  assert(finding(r, "contract-drift", "type of id"));
  assert(finding(r, "contract-drift", "enum meaning of Active"));
  assert(finding(r, "function-rename", "#read"));
  combined(r, "dependency-removed", "model.ts#read");
  assert(finding(r, "contract-drift", "missing unknown"));
});

test("OpenAPI local reference, closed request, typed response and JSON Schema changes", (t) => {
  const response = {
    content: { "application/json": { schema: { $ref: "./user.schema.json" } } },
  };
  const spec = {
    openapi: "3.0.0",
    paths: {
      "/users/{id}": {
        get: { responses: { 200: response } },
        post: { requestBody: response, responses: {} },
      },
    },
  };
  const shape = (type) => ({
    type: "object",
    properties: { id: { type }, display: { type: "string" } },
    additionalProperties: type === "integer",
    required: type === "integer" ? ["id"] : ["id", "display"],
  });
  const f = branches(
    t,
    {
      "openapi.yaml": spec,
      "user.schema.json": shape("integer"),
      "view.ts": "",
    },
    {
      "view.ts":
        'interface User {id:number;display:string}\naxios.get<User>("/users/42"); axios.post("/users/42",{id:1,other:true})',
    },
    { "user.schema.json": shape("string") },
  );
  const r = f.scan();
  edge(r, "view.ts", "openapi", "openapi.yaml");
  edge(r, "openapi.yaml", "$ref", "user.schema.json");
  combined(r, "contract-mismatch", "extra other");
  assert(finding(r, "contract-mismatch", "missing display"));
  combined(r, "contract-mismatch", "openapi GET /users/42 · type of id");
  assert(finding(r, "contract-drift", "json-schema user.schema.json"));
  assert(!r.gaps.length, JSON.stringify(r.gaps));
});

test("GraphQL joins nested selections across files, respects aliases and clears after repair", (t) => {
  const types = "type User { id: ID! email: String }";
  const f = branches(
    t,
    {
      "schema.graphql": "type Query { user(id: ID!): User }",
      "types.gql": types,
      "view.graphql": "{user(id:1){id}}",
    },
    { "view.graphql": "query Profile { user(id:1){id address: email}}" },
    { "types.gql": "type User { id: ID! contact: String }" },
  );
  const r = f.scan();
  edge(r, "view.graphql", "graphql", "schema.graphql");
  edge(r, "view.graphql", "graphql", "types.gql");
  combined(r, "contract-mismatch", "graphql User · missing email");
  assert(!JSON.stringify(r.impact).includes("address"));
  f.git("switch", "feature");
  f.commit("restore field", { "types.gql": types });
  assert.equal(f.scan().verdict, "PASS");
});

test("Protobuf field numbers, enum values, gRPC input/output symbols and client paths", (t) => {
  const messages =
    'syntax="proto3"; package shop; message Item { string id=1; State state=2; } enum State { READY=0; END=1; }';
  const service =
    'syntax="proto3"; package shop; import "messages.proto"; service Cart { rpc Buy (Item) returns (Item); }';
  const f = branches(
    t,
    { "messages.proto": messages, "cart.proto": service, "client.js": "" },
    { "client.js": 'c.makeUnaryRequest("/shop.Cart/Buy", req)' },
    {
      "messages.proto": messages
        .replace("id=1", "id=3")
        .replace("END=1", "END=2"),
      "cart.proto": service.replace("Buy", "Submit"),
    },
  );
  const r = f.scan();
  edge(r, "cart.proto", "protobuf", "messages.proto");
  edge(r, "client.js", "grpc", "cart.proto");
  combined(r, "dependency-removed", "/shop.Cart/Buy");
  assert(finding(r, "contract-drift", "wire number of id"));
  assert(finding(r, "contract-drift", "enum meaning of END"));
  assert.deepEqual(r.gaps, []);
});

test("literal events and env readers reconcile four trees without exposing secrets", (t) => {
  const f = branches(
    t,
    {
      "producer.js": 'bus.emit("paid",{id:3,total:10})',
      ".env.example": "PAYMENT_KEY=doNotShare\nKEEP=ok",
      "worker.js": "",
    },
    {
      "worker.js":
        'bus.on("paid", ({total})=>consume(total)); use(process.env.PAYMENT_KEY)',
    },
    { "producer.js": 'bus.emit("paid",{id:3})', ".env.example": "KEEP=ok" },
  );
  const r = f.scan();
  combined(r, "dependency-removed", "PAYMENT_KEY");
  combined(r, "contract-mismatch", "event paid · missing total");
  assert(!JSON.stringify(r).includes("doNotShare"));
  assert.equal(r.verdict, "REVIEW");
  assert.equal(f.scan({ policy: { blockOnReview: true } }).verdict, "BLOCK");
});

test("equivalent HTTP paths conflict across modules, other methods stay independent", (t) => {
  const route = (method, id) =>
    'import express from "express"; const app=express(); app.' +
    method +
    '("/users/:' +
    id +
    '", handler)';
  for (const m of ["get", "post"]) {
    const r = branches(
      t,
      { base: "v1" },
      { "a.js": route("get", "user") },
      { "b.js": route(m, "id") },
    ).scan();
    if (m === "get") combined(r, "path-collision", "GET /users/{}");
    else assert.equal(r.verdict, "PASS");
  }
});

test("invalid data and unsupported constructs surface gaps without executing sources", (t) => {
  const r = branches(
    t,
    { "m.js": "throw Error('do not run')" },
    {},
    {
      "a.graphql": "type Query { missing",
      "b.proto": "message Bad { oneof nested { string a = 1; }}",
    },
  ).scan();
  assert.equal(r.verdict, "INCOMPLETE");
  assert(r.gaps.some((x) => x.includes("a.graphql")));
  assert(r.gaps.some((x) => x.includes("b.proto")));
});

test("graph CLI, evidence comparisons and safe additive changes", (t) => {
  const f = branches(
    t,
    { ...db, "schema.json": { properties: { a: { type: "string" } } } },
    {},
    {
      "schema.json": {
        properties: { a: { type: "string" }, b: { type: "boolean" } },
      },
    },
  );
  const cli = fileURLToPath(
    new URL("../skills/mergeproof/scripts/cli.mjs", import.meta.url),
  );
  const cmd = spawnSync(
    process.execPath,
    [cli, "graph", "feature", "main", "--json", "--evidence"],
    { cwd: f.cwd, encoding: "utf8" },
  );
  assert.equal(cmd.status, 0, cmd.stderr);
  const r = JSON.parse(cmd.stdout);
  assert.equal(r.verdict, "PASS");
  assert(r.decision.comparisons.some((x) => x.kind === "impact"));
  assert(r.impact.changes[0].changes.includes("extra b"));
  assert.throws(() => f.scan({ impact: "true" }), /boolean/);
});

test("an existing invalid field does not mask a separate merge-induced failure", (t) => {
  const f = branches(
    t,
    { "schema.ts": "export interface Request { id: number }", "client.ts": "" },
    {
      "client.ts":
        'import type {Request} from "./schema"; const r:Request={id:1, extra:true}',
    },
    { "schema.ts": "export interface Request { id: string }" },
  );
  const r = f.scan();
  combined(r, "contract-mismatch", "type of id");
  assert(!finding(r, "contract-mismatch", "extra extra"));
  assert.equal(
    r.impact.checks.find((c) => c.detail === "extra extra").states.target,
    "fail",
  );
});

test("removing a route reports the former provider, and query strings stay private", (t) => {
  const handler = (path) =>
    'import express from "express"; const app=express(); app.get("' +
    path +
    '", handler)';
  const f = branches(
    t,
    { "route.js": handler("/orders/:id"), "web.ts": "" },
    { "web.ts": 'fetch("/orders/10?key=private")' },
    { "route.js": handler("/items/:id") },
  );
  const r = f.scan();
  combined(r, "dependency-removed", "GET /orders/10");
  assert(r.edges.find((e) => e.kind === "rest").missing);
  assert(!JSON.stringify(r).includes("key=private"));
});

test("Python function renames and imported aliases retain producer locations", (t) => {
  const r = branches(
    t,
    { "app/provider.py": "def load(): return 1", "app/client.py": "" },
    { "app/client.py": "from .provider import load as get\nget()" },
    { "app/provider.py": "def fetch(): return 1" },
  ).scan();
  combined(r, "dependency-removed", "provider.py#load");
  assert(finding(r, "function-rename", "provider.py#fetch"));
});

test("historical schema links stay out of the candidate graph", (t) => {
  const body = (file) => ({
    type: "object",
    properties: { user: { $ref: file } },
  });
  const r = branches(
    t,
    {
      "main.schema.json": body("old.schema.json"),
      "old.schema.json": { type: "string" },
    },
    {},
    {
      "main.schema.json": body("new.schema.json"),
      "new.schema.json": { type: "string" },
    },
  ).scan();
  edge(r, "main.schema.json", "$ref", "new.schema.json");
  assert(!r.edges.some((e) => e.to === "old.schema.json"));
});

test("overlapping declarations stay uncertain, unsupported forms disclose coverage", (t) => {
  const r = branches(
    t,
    {
      "reader.js": "bus.on('ready', ({state})=>use(state))",
      "a.js": "bus.emit('ready',{state:true})",
    },
    {},
    {
      "b.js": "bus.emit('ready',{missing:2})",
      "bad.prisma": "model Unfinished {",
      "rpc.proto": "service Broken {rpc malformed;}",
    },
  ).scan();
  assert.equal(r.verdict, "INCOMPLETE");
  assert(r.gaps.some((g) => g.includes("Ambiguous event")));
  assert(r.gaps.some((g) => g.includes("Protobuf") || g.includes("gRPC")));
  assert(r.gaps.some((g) => g.includes("Prisma")));
  assert(!finding(r, "contract-mismatch", "missing state"));
});

test("limits are visible and unsupported text cannot inject HTML", (t) => {
  const hostile = "</script><img src=x onerror=alert(1)>";
  const r = branches(
    t,
    { "a.js": "bus.on(" + JSON.stringify(hostile) + ", handler)" },
    {},
    {
      "b.js": "bus.emit(" + JSON.stringify(hostile) + ", {})",
      "types.ts":
        "interface Wide { " +
        Array.from({ length: 1001 }, (_, i) => "key" + i + ": string").join(
          ";",
        ) +
        " }",
    },
  ).scan();
  assert.equal(r.verdict, "INCOMPLETE");
  assert(r.gaps.some((x) => x.includes("field limit")));
  assert(!html(r).includes(hostile));
  assert(html(r).includes("&lt;/script&gt;"));
});

test("a parser failure is not evidence that a provider disappeared", (t) => {
  const f = branches(
    t,
    { "api.graphql": "type Query { status: String }", "view.gql": "{status}" },
    {},
    { "api.graphql": "type Query {" },
  );
  const r = f.scan();
  assert.equal(r.verdict, "INCOMPLETE");
  assert(!finding(r, "dependency-removed", "Query"));
  assert.equal(
    r.impact.checks.find((c) => c.name === "Query").states.candidate,
    "unknown",
  );
});

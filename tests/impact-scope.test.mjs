import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";
function scan(t, files) {
  const f = repo();
  t.after(f.close);
  f.branches(
    files,
    { "a.js": "export const a=1;" },
    { "b.js": "export const b=2;" },
  );
  return audit("feature", "main", {
    cwd: f.cwd,
    impact: true,
    evidence: true,
  }).impact;
}
test("bindings do not leak between functions or into callbacks", (t) => {
  const fails = check(t, {
    "x.ts": `interface Input {user:string}
function a(input:Input){const x=[1].map(input=>input.id);return input.bad}
function b(input:{age:number}){return input.age}
function c(input:Input){ {const input={id:1}; input.id} return input.user}`,
  });
  assert.deepEqual(
    fails.map((c) => c.detail),
    ["missing bad"],
  );
});
test("method calls, typed arrays and named object types keep primitive mismatch detection", (t) => {
  const fails = check(t, {
    "x.ts": `interface Item { id:string }
interface Group { names:string[]; item: Item; count:number; get():void }
function a(g:Group){g.get();g.missing()}
const value:Group={names:['ok'],item:{id:'x'},count:'bad',get(){}};`,
  });
  assert.deepEqual(fails.map((c) => c.detail).sort(), [
    "missing missing",
    "type of count",
  ]);
});
const py = (factory, path) =>
  "from fastapi import FastAPI, APIRouter\napp=" +
  factory +
  "\n@app.get('" +
  path +
  "')\ndef view(): pass\n";
test("FastAPI roots and router prefixes distinguish equal suffixes", (t) => {
  const fails = check(t, {
    "one.py": py("FastAPI()", "/health"),
    "two.py": py("FastAPI()", "/health"),
    "a.py": py("APIRouter(prefix='/x')", "/read"),
    "b.py": py("APIRouter(prefix='/y')", "/read"),
  });
  assert.deepEqual(fails, []);
});
test("equal router prefixes still collide", (t) => {
  const fails = check(t, {
    "one.py": py("APIRouter(prefix='/x')", "/read"),
    "two.py": py("APIRouter(prefix='/x')", "/read"),
  });
  assert.deepEqual(
    fails.map((x) => x.name),
    ["GET /x/read"],
  );
});

function check(t, files) {
  return scan(t, files).checks.filter((c) => c.states.candidate === "fail");
}
test("inherited properties resolve and unknown bases require review", (t) => {
  const r = scan(t, {
    "base.ts": "export interface Base { value:number; id:string }",
    "x.ts":
      "import {Base} from './base';interface Child extends Omit<Base,'id'> { name:string }; function f(x:Child){return [x.value,x.id,x.bad]}; interface Other extends External{};function g(y:Other){return y.data}",
  });
  assert.deepEqual(
    r.checks
      .filter((c) => c.states.candidate === "fail")
      .map((c) => c.detail)
      .sort(),
    ["missing bad", "missing id"],
  );
  assert.ok(
    r.manualReview.some(
      (x) => x.kind === "ts-inheritance" && x.field === "data",
    ),
  );
});
test("App Router resolves a static API endpoint before wildcard providers", (t) => {
  const r = scan(t, {
    "src/app/api/item/route.ts": "export async function POST(){}",
    "client.ts": "fetch('/api/item',{method:'POST'})",
    "other.py": py("APIRouter(prefix='/translation')", "/{id}"),
  });
  assert.ok(
    r.checks.some(
      (c) =>
        c.name === "POST /api/item" &&
        c.producer === "src/app/api/item/route.ts",
    ),
  );
});

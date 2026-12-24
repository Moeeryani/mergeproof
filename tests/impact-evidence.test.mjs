import test from "node:test";
import assert from "node:assert/strict";
import { repo } from "../benchmark/fixtures.mjs";
import { audit } from "../skills/mergeproof/scripts/audit.mjs";

function merge(t, base, target, source) {
  const f = repo();
  t.after(f.close);
  f.branches(base, target, source);
  return audit("feature", "main", { cwd: f.cwd, impact: true, evidence: true });
}

const mock = "fake.emit('ready',{wrong:1});fake.emit('ready',{wrong:2})";
const reader = "bus.on('ready', ({state})=>use(state))";

test("a test emitter cannot satisfy a runtime listener", t => {
  const r = merge(t, {"test/bus.test.js":mock}, {}, {"app.js":reader});
  assert.equal(r.verdict,"INCOMPLETE");
  assert(!r.edges.some(e=>e.kind==="event"));
  assert(!r.gaps.some(g=>g.includes("Ambiguous event")));
  assert(r.impact.manualReview.some(x=>x.kind==="test-emitter"));
});
test("test doubles cannot mask a real event payload regression", t => {
  const r = merge(t, {"tests/bus.js":mock,"emit.js":"bus.emit('ready',{state:1})"},
    {"app.js":reader},{"emit.js":"bus.emit('ready',{wrong:1})"});
  assert.equal(r.verdict,"REVIEW");
  assert(r.findings.some(f=>f.origin==="combined-only" && f.message.includes("missing state")));
});
test("unrelated passing contracts do not prove a changed file", t => {
  const r=merge(t, {"a.js":reader,"b.js":"bus.emit('ready',{state:1})"}, {}, {"other.js":"run()"});
  assert.equal(r.verdict,"INCOMPLETE");
  assert(r.gaps.some(x=>x.includes("No applicable impact")));
});
test("empty impact evidence does not certify a documentation edit", t => {
  const r=merge(t, {"a.js":"run()"}, {}, {"notes.md":"update"});
  assert.equal(r.verdict,"INCOMPLETE");
});
test("named CommonJS consumer detects a removed export across parents", t => {
  const r=merge(t, {"lib/index.js":"exports.Item = Item;"},
    {"bin/a.js":"const lib = require('../lib'); new lib.Item()"},
    {"lib/index.js":"exports.Other = Other;"});
  assert(r.findings.some(f=>f.rule==="dependency-removed" && f.origin==="combined-only"));
});
test("destructured CommonJS aliases check the original export", t => {
  const r=merge(t, {"lib.js":"module.exports = {read};"}, {},
    {"main.js":"const {read: load} = require('./lib'); load()"});
  assert(r.impact.checks.some(x=>x.name==="lib.js#read" && x.states.candidate==="pass"));
  assert.equal(r.verdict,"PASS");
});
test("malformed deleted base document stays visible with its revision", t => {
  const r=merge(t, {"ci.yml":"key: [","a":"a"}, {"ci.yml":null},{"b":"b"});
  assert(r.gaps.some(g=>g.includes("ci.yml") && g.includes("base") && g.includes("removed")));
});

test("multiple runtime senders remain ambiguous with a test double", t => {
  const r=merge(t, {"src/a.js":"a.emit('ready',{state:1})","spec/m.js":mock},
    {"main.js":reader},{"src/b.js":"b.emit('ready',{state:2})"});
  assert.equal(r.verdict,"INCOMPLETE");
  assert(r.gaps.some(x=>x.includes("Ambiguous event")));
});
test("a mock cannot replace a removed runtime source", t => {
  const r=merge(t, {"app.js":reader,"send.js":"bus.emit('ready',{state:1})"},
    {"__mocks__/sender.js":mock},{"send.js":null});
  assert(r.findings.some(f=>f.rule==="dependency-removed"));
  assert.notEqual(r.verdict,"PASS");
});
test("target-only evidence does not certify an unrelated incoming edit", t => {
  const r=merge(t, {"a.js":reader}, {"b.js":"bus.emit('ready',{state:1})"}, {"README.md":"change"});
  assert.equal(r.verdict,"INCOMPLETE");
  assert.equal(r.impact.applicable,0);
});
test("a reassigned exports alias cannot prove a property", t => {
  const r=merge(t, {"lib.cjs":"module.exports = {}; exports.read = read;"},{},
    {"main.js":"const {read}=require('./lib.cjs')"});
  assert.equal(r.verdict,"INCOMPLETE");
});
test("a bound return-field check provides evidence after a repair", t => {
  const r=merge(t, {"lib.js":"export function buy(){return {cost:1}}"}, {},
    {"view.js":"import {buy} from './lib'; buy().cost"});
  assert.equal(r.verdict,"PASS");
  assert(r.semantic.verifiedFields.some(x=>x.field==="cost"));
});
test("suppressing an unrelated advisory does not grant a coverage pass", async () => {
  const {evaluate} = await import("../skills/mergeproof/scripts/evidence.mjs");
  const raw={tree:"a",base:"b",gaps:[],impact:{checks:[],insufficient:true},
    findings:[{level:"review",rule:"package-contract",file:"package.json",message:"Review"}]};
  const signal=evaluate(raw).decision.signals[0];
  assert.equal(evaluate(raw,{suppress:[signal.fingerprint]}).verdict,"INCOMPLETE");
});

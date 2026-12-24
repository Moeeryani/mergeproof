/** Offline acceptance against the installed API in a disposable npm prefix. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "../benchmark/fixtures.mjs";

const local = createRequire(resolve(process.argv[2], "check.cjs"));
const { audit } = await import(pathToFileURL(local.resolve("@moeeryani/mergeproof")));
for (const [name, header, route] of [
  ["express", 'const api=require("express").Router()',
    (method, key) => 'api.' + method + '("/orders/:' + key + '",(req,res)=>res.end())'],
  ["fastapi", 'from fastapi import APIRouter\napi=APIRouter()',
    (method, key) => '@api.' + method + '("/orders/{' + key + '}")\ndef ' + key + '(' + key + ': str): return 1'],
  ["flask", 'from flask import Flask\napi=Flask(__name__)',
    (method, key) => '@api.route("/orders/<' + key + '>", methods=["' + method.toUpperCase() + '"])\ndef ' + key + '(' + key + '): return 1'],
]) {
  const f = repo();
  try {
    const path = name === "express" ? "routes.js" : "routes.py";
    const body = (a, b) => ({[path]: [header, a, "", "", "marker=1", "", "", b, ""].join("\n")});
    f.branches(body("", ""), body(route("get","sku"), ""), body("",route("get","code")));
    for (const repaired of [false,true]) {
      if (repaired) {
        f.git("switch", "-q", "feature");
        f.commit("use separate method", body("",route("post","code")));
      }
      for (const [a,b] of [["feature","main"],["main","feature"]]) {
        const r = audit(a,b,{cwd:f.cwd,deep:true,evidence:true});
        console.log(name, a, repaired ? "repaired" : "broken", r.verdict, r.findings.map(x=>x.rule));
        assert.deepEqual(r.conflicts, []);
        assert.deepEqual(r.gaps, []);
        assert.equal(r.findings.some(x=>x.rule==="route-collision" && x.framework===name), !repaired);
        assert.equal(r.verdict==="PASS", repaired);
      }
    }
  } finally { f.close(); }
}

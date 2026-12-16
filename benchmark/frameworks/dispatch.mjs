// Execute only the synthetic handlers defined below, never a cloned project.
import { repo } from "../fixtures.mjs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
for (const framework of ["fastapi", "flask", "express"]) {
  const node = framework === "express";
  const file = node ? "routes.cjs" : "routes.py";
  const start = {
    fastapi:
      "from fastapi import FastAPI\nfrom fastapi.testclient import TestClient\napp=FastAPI()",
    flask: "from flask import Flask\napp=Flask(__name__)",
    express: 'const express=require("express")\nconst app=express()',
  }[framework];
  const request = {
    fastapi:
      'r=TestClient(app).get("/cart/42")\nprint(r.json() if r.status_code==200 else "missing")',
    flask:
      'r=app.test_client().get("/cart/42")\nprint(r.text if r.status_code==200 else "missing")',
    express:
      'require("supertest")(app).get("/cart/42").then(r=>console.log(r.status===200?r.text:"missing"))',
  }[framework];
  const handler = (id) =>
    node
      ? 'app.get("/cart/:' + id + '",(req,res)=>res.send("' + id + '"))'
      : '@app.get("/cart/' +
        (framework === "flask" ? "<" + id + ">" : "{" + id + "}") +
        '")\ndef ' +
        id +
        "(" +
        id +
        ':str): return "' +
        id +
        '"';
  const files = (x, y) => ({
    [file]: [start, x, "", "", "middle=42", "", "", y, request].join("\n"),
  });
  const t = repo();
  try {
    t.branches(
      files("", ""),
      files(handler("first"), ""),
      files("", handler("second")),
    );
    const r = audit("feature", "main", { cwd: t.cwd, deep: true });
    assert.equal(
      r.findings.filter((f) => f.rule === "route-collision").length,
      1,
    );
    t.git("merge", "--no-edit", "feature");
    assert.equal(r.tree, t.git("rev-parse", "HEAD^{tree}"));
    const results = [r.base, r.target, r.source, r.tree].map((ref) =>
      execFileSync(node ? process.execPath : "python3", ["-"], {
        input: t.git("show", ref + ":" + file),
        cwd: t.cwd,
        encoding: "utf8",
      }).trim(),
    );
    assert.deepEqual(results, ["missing", "first", "second", "first"]);
    console.log(framework, results);
  } finally {
    t.close();
  }
}

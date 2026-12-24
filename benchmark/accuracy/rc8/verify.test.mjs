import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";

test("offline historical summary rejects missing, repeated, tampered or misattributed reports", t => {
  const root = mkdtempSync(join(tmpdir(), "mp-real-"));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,"results"));
  const pins = Array.from({length:40}, (_,i) => ({
    project: i<20 ? "a" : "b", merge:String(i), actual:"tree"+i, source:"s"+i,target:"t"+i,
  }));
  writeFileSync(join(root,"results","selection.json"),JSON.stringify(pins));
  const rows = pins.map(p => {
    const bytes = JSON.stringify({
      tree:p.actual, recorded:p.merge, source:p.source, target:p.target, verdict:"PASS",
      version:"0.4.0-rc.8", dirty:false, decision:{coverage:{complete:true},comparisons:[]},
      impact:{checks:[]}, conflicts:[],changes:[],findings:[],gaps:[],resolutionDelta:[],
    });
    writeFileSync(join(root,"results",p.merge+".json.gz"),gzipSync(bytes));
    return {...p,complete:true,conflicts:0,comparisons:0,changed:0,gaps:[],delta:0,findings:[],
      verdict:"PASS",digest:createHash("sha256").update(bytes).digest("hex")};
  });
  function run(input) {
    writeFileSync(join(root,"observations.jsonl"),input.map(row=>JSON.stringify(row)).join("\n"));
    return spawnSync(process.execPath,[fileURLToPath(new URL("./verify.mjs",import.meta.url)),root],{encoding:"utf8"});
  }
  const ok = run(rows);
  assert.equal(ok.status,0,ok.stderr);
  assert.equal(JSON.parse(ok.stdout).a.passWithoutEitherComparison,20);
  for (const input of [rows.slice(1),[rows[1],...rows.slice(1)],
    ...[{digest:"wrong"},{actual:"wrong"},{complete:false},{verdict:"BLOCK"},{comparisons:10}]
      .map(change=>[{...rows[0],...change},...rows.slice(1)])])
    assert.equal(run(input).status,1);
});

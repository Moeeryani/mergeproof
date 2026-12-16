import { overview } from "./review.mjs";

export function sarif(r) {
  const observations = r.decision
    ? r.decision.signals.map((signal) => ({
        ...r.findings[signal.indices[0]],
        signal,
      }))
    : r.findings;
  const results = observations.concat(
    r.gaps.map((message) => ({ rule: "incomplete", message })),
    r.conflicts.map((file) => ({
      rule: "git-conflict",
      file,
      message: "Text conflict",
      level: "break",
    })),
  );
  const ids = [...new Set(results.map((f) => f.rule))];
  const index = new Map(ids.map((id, i) => [id, i]));
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "MergeProof",
            rules: ids.map((id) => ({
              id,
              shortDescription: { text: "MergeProof · " + id },
            })),
            version: r.version,
            informationUri: "https://github.com/Moeeryani/mergeproof",
          },
        },
        ...(r.decision
          ? {
              properties: {
                ...overview(r),
                mode: r.mode,
              },
            }
          : {}),
        results: results.map((f) => ({
          ruleId: f.rule,
          ruleIndex: index.get(f.rule),
          level: f.level === "break" ? "error" : "warning",
          message: { text: f.message },
          ...(f.signal
            ? {
                partialFingerprints: { "mergeproof/v1": f.signal.fingerprint },
                properties: {
                  ...(f.remedy ? { remedy: f.remedy } : {}),
                  evidence: f.signal.evidence,
                  attribution: f.signal.attribution,
                  observations: f.signal.indices.length,
                },
                ...(f.signal.suppressed
                  ? { suppressions: [{ kind: "external", status: "accepted" }] }
                  : {}),
              }
            : {}),
          ...(f.file &&
          !f.file.split("/").some((x) => !x || x === "." || x === "..")
            ? {
                locations: [
                  {
                    physicalLocation: {
                      artifactLocation: {
                        uri: f.file
                          .split("/")
                          .map(encodeURIComponent)
                          .join("/"),
                      },
                      ...(Number.isSafeInteger(f.line) && f.line > 0
                        ? { region: { startLine: f.line } }
                        : {}),
                    },
                  },
                ],
              }
            : {}),
        })),
      },
    ],
  };
}
export function dot(r) {
  const q = JSON.stringify;
  return (
    [
      "digraph MergeProof {",
      "rankdir=LR;",
      ...r.edges.map(
        (e) =>
          q(e.from) +
          " -> " +
          q(e.to) +
          " [label=" +
          q(
            [e.kind, e.symbol, e.missing ? "missing" : null]
              .filter(Boolean)
              .join(" · "),
          ) +
          "];",
      ),
      "}",
    ].join("\n") + "\n"
  );
}
export function risk(r) {
  const active = r.decision
    ? r.decision.signals
        .filter((s) => !s.suppressed)
        .map((s) => r.findings[s.indices[0]])
    : r.findings;
  const high = active.filter(
    (f) => f.origin === "combined-only" || f.states?.candidate === "split",
  ).length;
  return {
    priority:
      r.verdict === "BLOCK" || r.verdict === "CONFLICT"
        ? "critical"
        : high
          ? "high"
          : r.gaps.length || r.verdict === "INCOMPLETE"
            ? "incomplete"
            : active.length
              ? "review"
              : "routine",
    combinedSignals: high,
    openChecks: r.checks.length,
  };
}
// A generated test compares a fresh committed snapshot to a fixed baseline.
// It runs the static analyzer only, and fails closed on insufficient evidence.
export function regression(r) {
  if (!r.tree || r.demo)
    throw Error("Generate checks from a real, resolved branch comparison");
  const ids = r.findings
    .filter((f) => f.rule !== "runtime-test")
    .map((f) => [f.rule, f.file]);
  if (!ids.length) throw Error("No static regression candidates available");
  return `// Review and commit the intended assertions. Run with node --test from the project root.
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {delimiter,join,isAbsolute} from 'node:path'
function launcher(){
 const bin=process.env.MERGEPROOF_BIN
 if(bin) return /[.][cm]?js$/i.test(bin)?[process.execPath,bin]:[bin]
 if(process.platform!=='win32')return ['mergeproof']
 const script='@moeeryani/mergeproof/skills/mergeproof/scripts/cli.mjs'
 try{return [process.execPath,createRequire(import.meta.url).resolve(script)]}catch{}
 for(const dir of (process.env.PATH||'').split(delimiter)){
   const file=join(dir,'node_modules',script)
   if(isAbsolute(dir)&&existsSync(file))return [process.execPath,file]
 }
 throw Error('Set MERGEPROOF_BIN to the absolute path of cli.mjs')
}
const target=${JSON.stringify(r.target)}
const expectedResolved=${JSON.stringify(ids)}
test('MergeProof regression against '+target.slice(0,10),()=>{
 let raw
 const [program,...args]=launcher()
 try { raw=execFileSync(program,[...args,'audit','HEAD',target,'--deep','--json'],{encoding:'utf8',maxBuffer:32e6}) }
 catch(e){if(!e.stdout)throw e;raw=e.stdout}
 const report=JSON.parse(raw)
 assert.ok(report.tree,'Merge simulation failed')
 assert.equal(report.semantic?.skipped??0,0,'Incomplete syntax coverage')
 assert.deepEqual(report.gaps,[])
 for(const [rule,file] of expectedResolved)assert.ok(!report.findings.some(f=>f.rule===rule&&f.file===file),rule+' at '+file)
})
`;
}

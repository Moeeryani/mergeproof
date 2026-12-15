export function sarif(r) {
  const results = r.findings.concat(
    r.gaps.map((message) => ({ rule: "incomplete", message })),
    r.conflicts.map((file) => ({
      rule: "git-conflict",
      file,
      message: "Text conflict",
      level: "break",
    })),
  );
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "MergeProof",
            version: r.version,
            informationUri: "https://github.com/Moeeryani/mergeproof",
          },
        },
        results: results.map((f) => ({
          ruleId: f.rule,
          level: f.level === "break" ? "error" : "warning",
          message: { text: f.message },
          ...(f.file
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
                      region: { startLine: f.line ?? 1 },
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
        (e) => q(e.from) + " -> " + q(e.to) + " [label=" + q(e.kind) + "];",
      ),
      "}",
    ].join("\n") + "\n"
  );
}
export function risk(r) {
  const high = r.findings.filter(
    (f) => f.origin === "combined-only" || f.states?.candidate === "split",
  ).length;
  return {
    priority:
      r.verdict === "BLOCK" || r.verdict === "CONFLICT"
        ? "critical"
        : high
          ? "high"
          : r.gaps.length
            ? "incomplete"
            : r.findings.length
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
const target=${JSON.stringify(r.target)}
const expectedResolved=${JSON.stringify(ids)}
test('MergeProof regression against '+target.slice(0,10),()=>{
 let raw
 try { raw=execFileSync(process.env.MERGEPROOF_BIN||'mergeproof',['audit','HEAD',target,'--deep','--json'],{encoding:'utf8',maxBuffer:32e6}) }
 catch(e){if(!e.stdout)throw e;raw=e.stdout}
 const report=JSON.parse(raw)
 assert.ok(report.tree,'Merge simulation failed')
 assert.equal(report.semantic?.skipped??0,0,'Incomplete syntax coverage')
 assert.deepEqual(report.gaps,[])
 for(const [rule,file] of expectedResolved)assert.ok(!report.findings.some(f=>f.rule===rule&&f.file===file),rule+' at '+file)
})
`;
}

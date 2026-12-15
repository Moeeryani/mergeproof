#!/usr/bin/env node
import { parseArgs, stripVTControlCharacters } from "node:util";
import { writeFileSync } from "node:fs";
import { pullRequest } from "./pr.mjs";
import { audit } from "./audit.mjs";
import { html, summary } from "./report.mjs";
try {
  const { values: v, positionals: p } = parseArgs({
    allowPositionals: true,
    options: {
      deep: { type: "boolean" },
      json: { type: "boolean" },
      html: { type: "string" },
      output: { type: "string" },
      actual: { type: "string" },
      version: { type: "boolean" },
      help: { type: "boolean" },
      "changed-contracts": { type: "boolean" },
    },
  });
  if (v.version) console.log("0.1.0");
  else if (v.help || !p.length)
    console.log(
      "mergeproof pr NUMBER [--deep]\nmergeproof audit SOURCE TARGET [--deep] [--json] [--output report.json] [--html report.html] [--actual MERGE] [--changed-contracts]\nExit 0 review required, 1 breaking change, 2 Git conflict, 3 incomplete or error.",
    );
  else {
    const pr = p[0] === "pr" && p.length === 2 ? pullRequest(p[1]) : null;
    if (!pr && (p.length !== 3 || p[0] !== "audit"))
      throw Error("Expected audit SOURCE TARGET");
    const r = audit(pr?.source ?? p[1], pr?.target ?? p[2], v);
    pr?.verify();
    const json = JSON.stringify(r, null, 2) + "\n";
    if (v.output) writeFileSync(v.output, json, { flag: "wx", mode: 0o600 });
    if (v.html) writeFileSync(v.html, html(r), { flag: "wx", mode: 0o600 });
    console.log(
      v.json
        ? json
        : stripVTControlCharacters(summary(r, v["changed-contracts"])),
    );
    process.exitCode = { BLOCK: 1, CONFLICT: 2, INCOMPLETE: 3, REVIEW: 0 }[
      r.verdict
    ];
  }
} catch (e) {
  console.error(
    "MergeProof:",
    stripVTControlCharacters(e.message).split("\n")[0],
  );
  process.exitCode = 3;
}

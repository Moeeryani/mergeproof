#!/usr/bin/env node
import { scanCommand, scanFlags } from "./scan-cli.mjs";
import { repairCommand, repairFlags } from "./repair-cli.mjs";
import { commands, planningFlags, planningCommand } from "./parallel-cli.mjs";
import { contractTest } from "./generate.mjs";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { writeFileSync } from "node:fs";
import { setup, overview, brief } from "./review.mjs";
import { writablePR, githubPayload } from "./github.mjs";
import { pullRequest } from "./pr.mjs";
import { audit, evaluate } from "./audit.mjs";
import { html, summary, annotations, draft } from "./report.mjs";
import { project, defaultRefs } from "./project.mjs";
import { demo } from "./demo.mjs";
import { dot, regression, risk, sarif } from "./outputs.mjs";
try {
  const { values: v, positionals: p } = parseArgs({
    allowPositionals: true,
    options: {
      ...scanFlags,
      brief: { type: "boolean" },
      repo: { type: "string" },
      "post-comment": { type: "boolean" },
      "post-check": { type: "boolean" },
      "github-preview": { type: "string" },
      ...repairFlags,
      target: { type: "string" },
      "max-size": { type: "string" },
      limit: { type: "string" },
      "include-untracked": { type: "boolean" },
      interval: { type: "string" },
      count: { type: "string" },
      once: { type: "boolean" },
      counterexamples: { type: "boolean" },
      evidence: { type: "boolean" },
      "block-on-review": { type: "boolean" },
      suppress: { type: "string", multiple: true },
      sarif: { type: "string" },
      dot: { type: "string" },
      "generate-tests": { type: "string" },
      "contract-test": { type: "string" },
      runner: { type: "string" },
      repeat: { type: "string" },
      image: { type: "string" },
      discover: { type: "boolean" },
      suggest: { type: "string" },
      check: { type: "string" },
      draft: { type: "string" },
      annotations: { type: "string" },
      impact: { type: "boolean" },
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
  const reportFlags = ["output", "json", "html", "sarif", "brief", "evidence"];
  const reportsOnly = (...allowed) =>
    Object.keys(v).every((k) => reportFlags.includes(k) || allowed.includes(k));
  const posting = v["post-check"] || v["post-comment"];
  if (posting || v.repo !== undefined) {
    if (
      !posting ||
      p[0] !== "pr" ||
      !v.repo ||
      !reportsOnly("post-comment", "post-check", "repo")
    )
      throw Error(
        "Use pr NUMBER --repo OWNER/NAME with --post-comment or --post-check and static report flags only",
      );
    v.evidence = v.deep = true;
  }
  if (v["github-preview"] !== undefined) {
    if (
      !v["github-preview"] ||
      !["pr", "audit"].includes(p[0]) ||
      !reportsOnly("github-preview")
    )
      throw Error(
        "Use --github-preview FILE with audit or pr and static report flags only",
      );
    v.evidence = v.deep = true;
  }
  if (v.brief) {
    if (
      ![undefined, "setup", "pr", "audit", "demo"].includes(p[0]) ||
      v.json ||
      v["changed-contracts"]
    )
      throw Error("Use --brief with a terminal audit, setup, pr or demo");
    v.evidence = true;
  }
  if (v.version) console.log("0.4.0-rc.6");
  else if (v.help)
    console.log(`mergeproof [audit|discover|graph] [SOURCE TARGET] [--deep]
mergeproof setup | demo | doctor
mergeproof pr NUMBER [--github-preview FILE]
Explicit GitHub writes: pr NUMBER --repo OWNER/NAME [--post-comment] [--post-check]
Compact terminal evidence: --brief
mergeproof scan SOURCE TARGET [--cache-dir DIR] [--memory-mb 96..1536] [--max-modules 1..12000] [--timeout-ms MS] [--json]
mergeproof repair SOURCE TARGET [--rule ID] [--patch FILE] [--runner NAME] [--test-out FILE] [--adapter FILE]
Optional repair verification: --verify [--repeat 2..3] [--image DIGEST]
Optional model advice: --ai-url URL --model NAME --share-repair [--allow-remote] [--use-api-key]
mergeproof matrix REF REF ... [--target HEAD] [--max-size 2..6] [--limit 1..128]
mergeproof stack REF ... [--target HEAD] [--limit 1..128]
mergeproof worktrees | watch [--target HEAD] [--include-untracked] [--max-size 2..6] [--limit 1..128]
Watch: --interval MS [--once | --count N] [--json]
Planning uses evidence and impact analysis. Use local branch names, commits or pr:NUMBER.
Reports: --json --html FILE --output FILE --draft FILE --annotations FILE --sarif FILE --dot FILE --generate-tests FILE --contract-test FILE.py|FILE.mjs
Comparison: --actual SHA --discover --suggest FILE --changed-contracts
Semantic dependencies: graph or --impact (includes deep analysis)
Numeric witnesses: --counterexamples (includes discovery and numeric values)
Opt-in execution: --check FILE [--repeat 1..3] [--runner node|unittest|jest|vitest|pytest|phpunit] [--image DIGEST]
Evidence mode: --evidence [--block-on-review] [--suppress SHA256 ...]
Exit 0 PASS (scoped) or REVIEW, 1 break, 2 conflict, 3 incomplete or error.`);
  else if (p[0] === "scan") await scanCommand(p, v);
  else if (Object.keys(scanFlags).some((k) => Object.hasOwn(v, k)))
    throw Error("Scan options require scan");
  else if (p[0] === "repair") await repairCommand(p, v);
  else if (Object.keys(repairFlags).some((k) => Object.hasOwn(v, k)))
    throw Error("Repair options require the repair command");
  else if (commands.includes(p[0])) await planningCommand(p, v);
  else if (planningFlags.some((k) => Object.hasOwn(v, k)))
    throw Error("Planning flags require matrix, stack, worktrees or watch");
  else if (p[0] === "doctor") {
    const result = project();
    console.log(
      v.json
        ? JSON.stringify(result, null, 2)
        : Object.entries(result)
            .map(([k, val]) => k + "  " + JSON.stringify(val))
            .join("\n"),
    );
    if (!result.git || !result.head || result.shallow) process.exitCode = 3;
  } else {
    if (p[0] === "setup") {
      if (p.length !== 1 || !reportsOnly())
        throw Error("Use setup with report flags only");
      const { source, target, deep, impact } = await setup();
      p.splice(0, 1, "audit", source, target);
      Object.assign(v, { deep, impact, evidence: true });
    }
    const cmd = p[0] ?? "audit";
    if (!["audit", "graph", "discover", "demo", "pr"].includes(cmd))
      throw Error("Unknown command. Run mergeproof --help");
    if (cmd === "demo" && (p.length > 1 || v.check || v.actual))
      throw Error("demo accepts output flags only");
    if (cmd === "pr" && p.length !== 2)
      throw Error("Expected a pull request number");
    if (!v.check && (v.runner || v.repeat || v.image))
      throw Error("Runner options require --check");
    if (cmd === "discover") v.discover = true;
    if (cmd === "graph" || v.dot) v.impact = true;
    if (cmd === "graph" || !p.length || v.dot || v["generate-tests"])
      v.deep = true;
    const pr = posting
      ? writablePR(v.repo, p[1])
      : cmd === "pr"
        ? pullRequest(p[1])
        : null;
    const refs = pr
      ? [pr.source, pr.target]
      : cmd === "demo"
        ? []
        : defaultRefs(p.slice(1));
    if (v.suggest) {
      if (/(^|[\\/])\.mergeproof\.json$/i.test(v.suggest))
        throw Error("Write suggestions outside the active policy");
      v.discover = true;
    }
    if (v.evidence) {
      v.policy = {
        blockOnReview: !!v["block-on-review"],
        suppress: v.suppress ?? [],
      };
    } else if (v["block-on-review"] || v.suppress) {
      throw Error("Decision policy requires --evidence");
    }
    let r = cmd === "demo" ? demo(v) : audit(...refs, v);
    if (cmd === "demo" && v.evidence) r = evaluate(r, v.policy);
    r.risk = risk(r);
    pr?.verify();
    if (r.decision) r.overview = overview(r);
    const payload = posting || v["github-preview"] ? githubPayload(r) : null;
    const json = JSON.stringify(r, null, 2) + "\n";
    const save = (file, contents) =>
      writeFileSync(file, contents, { flag: "wx", mode: 0o600 });
    if (v["github-preview"])
      save(v["github-preview"], JSON.stringify(payload, null, 2) + "\n");
    if (v.sarif) save(v.sarif, JSON.stringify(sarif(r), null, 2) + "\n");
    if (v.dot) save(v.dot, dot(r));
    if (v["contract-test"])
      save(v["contract-test"], contractTest(r, v["contract-test"]));
    if (v["generate-tests"]) save(v["generate-tests"], regression(r));
    if (v.draft) writeFileSync(v.draft, draft(r), { flag: "wx", mode: 0o600 });
    if (v.annotations)
      writeFileSync(v.annotations, annotations(r), { flag: "wx", mode: 0o600 });
    if (v.suggest && r.discovery) {
      const suggestions = r.discovery.suggestions
        .filter((item) => !item.unverified)
        .slice(0, 200)
        .map(({ id, op, left, right }) => ({ id, op, left, right }));
      writeFileSync(
        v.suggest,
        JSON.stringify({ rules: suggestions }, null, 2) + "\n",
        { flag: "wx", mode: 0o600 },
      );
    }
    if (v.output) writeFileSync(v.output, json, { flag: "wx", mode: 0o600 });
    if (v.html) writeFileSync(v.html, html(r), { flag: "wx", mode: 0o600 });
    if (posting) pr.post(r, payload, v);
    console.log(
      v.json
        ? json
        : v.brief
          ? brief(r)
          : cmd === "graph"
            ? dot(r)
            : stripVTControlCharacters(
                summary(r, v["changed-contracts"]) +
                  (cmd === "discover"
                    ? "\n" +
                      JSON.stringify(
                        {
                          suggestions: r.discovery?.suggestions,
                          sourceRules: r.semantic?.rules,
                        },
                        null,
                        2,
                      )
                    : ""),
              ),
    );
    process.exitCode = {
      BLOCK: 1,
      CONFLICT: 2,
      INCOMPLETE: 3,
      REVIEW: 0,
      PASS: 0,
    }[r.verdict];
  }
} catch (e) {
  console.error(
    "MergeProof:",
    stripVTControlCharacters(e.message).split("\n")[0],
  );
  process.exitCode = 3;
}

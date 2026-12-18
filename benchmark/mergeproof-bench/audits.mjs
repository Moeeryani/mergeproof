// Inspect actual public revisions on both sides of every labeled repair, and
// one deterministic control per project. No project imports or runtime options.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
const [cache, shard = "0", total = "1"] = process.argv.slice(2);
assert(
  cache &&
    Number.isInteger(+total) &&
    +total >= 1 &&
    Number.isInteger(+shard) &&
    +shard >= 0 &&
    +shard < +total,
);
const histories = readFileSync(
  new URL("./history.jsonl", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map(JSON.parse);
for (const [i, p] of histories.entries()) {
  if (i % Number(total) !== Number(shard)) continue;
  const cwd = resolve(cache, p.project.replace("/", "--"));
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_NO_LAZY_FETCH: "1",
        GIT_NO_REPLACE_OBJECTS: "1",
      },
    }).trim();
  let control = false;
  for (const [sha, baseline, field, fix] of p.mirrors) {
    if (!fix && control) continue;
    if (!fix) control = true;
    function run(revision, expected) {
      const start = performance.now();
      const r = audit(revision, baseline, { cwd, deep: true, evidence: true });
      assert.equal(r.tree, git("rev-parse", revision + "^{tree}"));
      const ids = new Set(
        r.discovery.suggestions
          .filter(
            (x) =>
              x.op === "equal" &&
              x.left.file === "package.json" &&
              x.left.pointer === "/" + field &&
              x.right.file === "package-lock.json" &&
              x.right.pointer === "/packages//" + field,
          )
          .map((x) => x.id),
      );
      const idx = r.findings.findIndex(
        (x) => x.rule === "inferred-equal" && ids.has(x.id),
      );
      const signal = r.decision.signals.find((s) => s.indices.includes(idx));
      return {
        revision,
        tree: r.tree,
        expected,
        observed: idx >= 0,
        evidence: signal?.evidence ?? null,
        verdict: r.verdict,
        complete: r.decision.coverage.complete,
        gaps: r.gaps.length,
        other: r.findings.length - Number(idx >= 0),
        paths: r.changes.length,
        ms: Math.round(performance.now() - start),
        peakKiB: process.resourceUsage().maxRSS,
      };
    }
    console.log(
      JSON.stringify({
        project: p.project,
        baseline,
        field,
        sha,
        fix,
        before: run(sha, !!fix),
        after: fix ? run(fix, false) : null,
      }),
    );
  }
}

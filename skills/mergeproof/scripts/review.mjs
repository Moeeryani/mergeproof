import { coverageLines } from "./coverage.mjs";
import { createInterface } from "node:readline";
import { stripVTControlCharacters } from "node:util";
import { project } from "./project.mjs";

const clean = (text) =>
  stripVTControlCharacters(text).replace(/[\p{Cc}\p{Bidi_Control}]/gu, " ");

export async function setup() {
  const p = project();
  if (!p.head || p.shallow)
    throw Error("Setup needs a Git checkout with full history and a commit.");
  const out = process.stderr;
  const lines = createInterface({ input: process.stdin, output: out });
  const answers = lines[Symbol.asyncIterator]();
  async function ask(label, fallback) {
    out.write(label + (fallback ? " [" + clean(fallback) + "]" : "") + " > ");
    const { done, value } = await answers.next();
    if (done) throw Error("Setup cancelled.");
    const ref = value.trim() || fallback;
    if (!ref || ref.startsWith("-") || clean(ref) !== ref)
      throw Error("Enter a local revision.");
    return ref;
  }
  try {
    out.write("MergeProof · committed files only · no settings saved\n");
    out.write(
      "Current branch · " + clean(p.branch || p.head.slice(0, 10)) + "\n",
    );
    const source = await ask("Incoming revision", "HEAD");
    const target = await ask("Integration revision", p.target);
    const scope = await ask("Analysis (standard, deep, impact)", "deep");
    if (!["standard", "deep", "impact"].includes(scope))
      throw Error("Choose standard, deep or impact.");
    return {
      source,
      target,
      deep: scope !== "standard",
      impact: scope === "impact",
    };
  } finally {
    lines.close();
  }
}

// Keep the same ordering in the terminal, structured export and local clients.
export function signals(r) {
  return r.decision.signals.map((s) => {
    const f = r.findings[s.indices[0]];
    return {
      ...s,
      file: f.file,
      line: f.line,
      message: f.message,
      remedy: f.remedy,
    };
  });
}

export function overview(r) {
  const active = r.decision.signals.filter((s) => !s.suppressed);
  const errors = active.filter((s) => s.severity === "error").length;
  return {
    schemaVersion: 1,
    verdict: r.verdict,
    source: r.source,
    target: r.target,
    coverageComplete: r.decision.coverage.complete,
    errors,
    warnings: active.length - errors,
    suppressed: r.decision.signals.length - active.length,
    conflicts: r.conflicts.length,
    gaps: r.gaps.length,
    manual: (r.checks ?? []).filter((c) => c.status === "Unverified").length,
  };
}

export function count(n, label) {
  return n + " " + label + (n === 1 ? "" : "s");
}

export function counts(o) {
  return [
    o.coverageComplete ? "Selected scope checked" : "Incomplete coverage",
    count(o.errors, "error"),
    count(o.warnings, "warning"),
    o.suppressed + " suppressed",
    count(o.conflicts, "conflict"),
    count(o.gaps, "gap"),
  ].join(" · ");
}

export function brief(r) {
  const o = overview(r);
  const active = signals(r)
    .filter((s) => !s.suppressed)
    .sort(
      (a, b) => Number(b.severity === "error") - Number(a.severity === "error"),
    );
  const items = [
    ...r.conflicts.map((path) => "Conflict · " + clean(path)),
    ...r.gaps.map((g) => "Gap · " + clean(g)),
    ...active.map((s) =>
      clean(
        [
          s.severity.toUpperCase(),
          s.file + (s.line ? ":" + s.line : ""),
          s.rule,
          s.evidence,
          s.attribution,
          s.message,
          s.remedy,
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    ),
  ];
  return [
    "MergeProof  /  " +
      o.verdict +
      "    " +
      o.source.slice(0, 10) +
      " → " +
      o.target.slice(0, 10),
    counts(o),
    ...coverageLines(r),
    ...items
      .slice(0, 5)
      .map((x) => (x.length > 320 ? x.slice(0, 319) + "…" : x)),
    ...(items.length > 5
      ? [count(items.length - 5, "more item") + ". Inspect the full report."]
      : []),
    o.manual +
      " unverified manual checks · " +
      {
        PASS: "Confirm behavior beyond the selected checks.",
        REVIEW: "Review the evidence and confirm intent.",
        BLOCK: "Resolve blocking signals and rerun the comparison.",
        CONFLICT: "Resolve Git conflicts before reviewing the candidate.",
        INCOMPLETE: "Inspect coverage and gaps in the JSON report.",
      }[o.verdict],
  ].join("\n");
}

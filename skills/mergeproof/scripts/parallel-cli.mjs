import { stripVTControlCharacters } from "node:util";
import { writeFileSync } from "node:fs";
import { matrix, stack, worktrees, watch } from "./audit.mjs";

export const commands = ["matrix", "stack", "worktrees", "watch"];
export const planningFlags = [
  "target",
  "max-size",
  "limit",
  "include-untracked",
  "interval",
  "count",
  "once",
];

function summary(r) {
  const lines = [
    "MergeProof / " +
      r.mode +
      " / " +
      r.verdict +
      (r.cycle
        ? " · sample " + r.cycle + (r.changed ? " · changed" : " · unchanged")
        : ""),
    "Target " + r.target.ref + " @ " + r.target.oid.slice(0, 10),
    r.testedOrders +
      " orders tried · " +
      r.untestedOrders +
      " untested · " +
      r.skippedSteps +
      " steps skipped · " +
      r.excluded.length +
      " larger sets outside scope",
  ];
  for (const w of r.worktrees ?? []) {
    lines.push(
      (w.branch ?? (w.bare ? "bare" : "detached")) +
        " · " +
        w.path +
        (w.locked ? " · locked" : ""),
    );
    for (const k of ["staged", "unstaged", "untracked"])
      if (w[k].length) lines.push("  " + k + "  " + w[k].join(", "));
  }
  if (!r.inputs.length) lines.push("No active worktree comparisons.");
  for (const i of r.interactions) {
    lines.push(i.refs.join(" ↔ "));
    if (i.overlap.length) lines.push("  Shared edits  " + i.overlap.join(", "));
    if (i.shared.length)
      lines.push("  Shared dependencies  " + i.shared.join(", "));
  }
  for (const c of r.combinations) {
    for (const order of c.orders) {
      lines.push(
        order.verdict +
          "  " +
          order.refs.join(" → ") +
          "  [" +
          order.steps.map((id) => "#" + id).join(", ") +
          "]",
      );
      for (const [a, b] of order.inversions)
        lines.push("  Ancestry suggests " + a + " before " + b);
      if (order.unattempted.length)
        lines.push("  Skipped  " + order.unattempted.join(", "));
    }
    if (c.differentTrees)
      lines.push("  Merge orders produced different trees.");
    if (c.recommended && c.refs.length > 1)
      lines.push(
        "  Suggested among tested orders  " + c.recommended.join(" → "),
      );
    if (c.untested.length)
      lines.push(
        "  Untested " +
          c.untested.length +
          " orders for " +
          c.refs.join(", ") +
          " · see --json",
      );
  }
  for (const step of r.steps) {
    const prefix = "  #" + step.id + "  ";
    for (const conflict of step.conflicts ?? [])
      lines.push(prefix + "Conflict  " + conflict);
    for (const item of step.findings ?? [])
      lines.push(
        prefix +
          (item.suppressed ? "Suppressed  " : "") +
          item.rule +
          "  " +
          item.file +
          "  " +
          item.message,
      );
    if (step.omittedFindings)
      lines.push(
        prefix + step.omittedFindings + " additional findings omitted.",
      );
    for (const gap of step.gaps) lines.push(prefix + gap);
    if (
      step.coverage &&
      !step.coverage.complete &&
      !step.gaps.length &&
      step.tree
    )
      lines.push(prefix + "Incomplete coverage · inspect --json");
  }
  for (const gap of r.gaps) lines.push("Gap  " + gap);
  return stripVTControlCharacters(lines.join("\n"));
}

export async function planningCommand([mode, ...refs], v) {
  const allowed = new Set([
    "json",
    "evidence",
    "target",
    "limit",
    "block-on-review",
    "suppress",
  ]);
  if (mode !== "watch") allowed.add("output");
  if (mode !== "stack") allowed.add("max-size");
  if (mode === "watch" || mode === "worktrees") {
    allowed.add("include-untracked");
    if (refs.length) throw Error("Use --target REF with " + mode);
  }
  if (mode === "watch")
    for (const name of ["interval", "count", "once"]) allowed.add(name);
  for (const flag of Object.keys(v))
    if (!allowed.has(flag))
      throw Error("--" + flag + " is unavailable for " + mode);
  const number = (k) => {
    if (v[k] === undefined) return;
    if (!/^[1-9][0-9]*$/.test(v[k]))
      throw Error("Expected a positive integer for --" + k);
    return Number(v[k]);
  };
  const options = {
    target: v.target,
    maxSize: number("max-size"),
    limit: number("limit"),
    includeUntracked: v["include-untracked"],
    policy: {
      blockOnReview: !!v["block-on-review"],
      suppress: v.suppress ?? [],
    },
  };
  function emit(r) {
    const json = JSON.stringify(r, null, mode === "watch" ? 0 : 2);
    if (v.output !== undefined)
      writeFileSync(v.output, json + "\n", { flag: "wx", mode: 0o600 });
    console.log(v.json ? json : summary(r));
    process.exitCode = {
      PASS: 0,
      REVIEW: 0,
      BLOCK: 1,
      CONFLICT: 2,
      INCOMPLETE: 3,
    }[r.verdict];
  }
  if (mode === "watch") {
    if (v.once && v.count !== undefined)
      throw Error("Use either --once or --count");
    const controller = new AbortController();
    const stop = () => controller.abort();
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    try {
      for await (const r of watch({
        ...options,
        interval: number("interval"),
        count: v.once ? 1 : number("count"),
        signal: controller.signal,
      }))
        emit(r);
    } finally {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
    }
  } else
    emit(
      mode === "worktrees"
        ? worktrees(options)
        : mode === "matrix"
          ? matrix(refs, options)
          : stack(refs, options),
    );
}

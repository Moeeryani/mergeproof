import { writeFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";
import { repair } from "./audit.mjs";

export const repairFlags = {
  rule: { type: "string" },
  patch: { type: "string" },
  "test-out": { type: "string" },
  adapter: { type: "string" },
  verify: { type: "boolean" },
  "ai-url": { type: "string" },
  model: { type: "string" },
  "share-repair": { type: "boolean" },
  "allow-remote": { type: "boolean" },
  "use-api-key": { type: "boolean" },
};
function describe(r) {
  const lines = [
    "MergeProof / repair / " + r.status + " / " + r.verdict,
    r.rule +
      " · " +
      r.before.verdict +
      " → " +
      r.after.verdict +
      " (static checks)",
    "Candidate " + r.before.tree + " → " + r.after.tree,
    "Preview only. Review the change in provider policy before applying it.",
    r.patch,
    "Generated " +
      r.test.file +
      " · " +
      r.test.runner +
      (r.test.adapter ? " with " + r.test.adapter : " · configuration only"),
  ];
  if (r.advice)
    lines.push(
      "Untrusted model explanation  " + JSON.stringify(r.advice.explanation),
    );
  if (r.failed.length) lines.push("Failing contracts  " + r.failed.join(", "));
  for (const item of r.added) lines.push("New finding  " + item.rule);
  for (const gap of [...r.before.gaps, ...r.after.gaps])
    lines.push("Gap  " + gap);
  if (r.runtime)
    for (const [name, state] of Object.entries(r.runtime.states))
      lines.push(
        name +
          "  " +
          state +
          "  " +
          (r.runtime.attempts[name] ?? []).join(", "),
      );
  else lines.push("No application test executed.");
  if (r.status === "incomplete")
    lines.push("Inspect coverage and attempts with --json.");
  return stripVTControlCharacters(lines.join("\n"));
}
export async function repairCommand(args, v) {
  if (args.length !== 3) throw Error("Expected repair SOURCE TARGET");
  const allowed = new Set([
    ...Object.keys(repairFlags),
    "json",
    "output",
    "repeat",
    "image",
    "runner",
  ]);
  for (const key of Object.keys(v))
    if (!allowed.has(key))
      throw Error("--" + key + " is unavailable for repair");
  const ai = [
    "ai-url",
    "model",
    "share-repair",
    "allow-remote",
    "use-api-key",
  ].some((k) => k in v)
    ? {
        url: v["ai-url"],
        model: v.model,
        share: v["share-repair"],
        allowRemote: v["allow-remote"],
        useKey: v["use-api-key"],
      }
    : undefined;
  const r = await repair(args[1], args[2], {
    rule: v.rule,
    runner: v.runner,
    adapter: v.adapter,
    verify: v.verify,
    image: v.image,
    repeat: v.repeat === undefined ? undefined : Number(v.repeat),
    ai,
  });
  const json = JSON.stringify(r, null, 2);
  const save = (file, data) =>
    writeFileSync(file, data, { mode: 0o600, flag: "wx" });
  if (v.output !== undefined) save(v.output, json + "\n");
  if (v["test-out"] !== undefined) save(v["test-out"], r.test.code);
  if (v.patch !== undefined) {
    if (["preview", "verified"].includes(r.status)) save(v.patch, r.patch);
    else
      console.error(
        "Patch export withheld. Inspect the rejected or incomplete simulation.",
      );
  }
  console.log(v.json ? json : describe(r));
  process.exitCode = { PASS: 0, REVIEW: 0, BLOCK: 1, INCOMPLETE: 3 }[r.verdict];
}

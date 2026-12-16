import { readFileSync } from "node:fs";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
import assert from "node:assert/strict";
const pins = JSON.parse(readFileSync(new URL("./cases.json", import.meta.url)));
const [cwd, shard = 0, parts = 1] = process.argv.slice(2);
const seen = new Set();
for (const [i, p] of pins.entries()) {
  assert.ok(!seen.has(p.tree));
  seen.add(p.tree);
  if (i < Number(process.argv[5] ?? 0) || i % Number(parts) !== Number(shard))
    continue;
  const r = audit(p.source, p.target, { cwd, deep: true });
  assert.equal(r.tree, p.tree);
  const scored = (f) =>
    f.rule === "identifier-collision" &&
    ["name", "shortName"].includes(f.field) &&
    /^_data\/chains\/[^/]+\.json$/.test(f.file);
  const found = r.findings
    .filter(scored)
    .map((f) => [f.field, ...[f.file, f.other].sort()])
    .sort();
  const expected = p.expected.slice().sort();
  const ok = JSON.stringify(found) === JSON.stringify(expected);
  console.log(
    JSON.stringify({
      i,
      ok,
      gaps: r.gaps.length,
      skipped: r.discovery.skipped,
      unreadable: r.discovery.unreadable ?? [],
      extra: r.findings
        .filter((f) => !scored(f))
        .map((f) => [f.rule, f.field, f.file, f.other]),
      ...(r.gaps.length ? { reasons: r.gaps } : {}),
      ...(ok ? {} : { found, expected }),
    }),
  );
  if (!ok) process.exitCode = 1;
}

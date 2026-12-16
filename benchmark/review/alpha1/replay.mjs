// Cache local observations independently of verdict policy. Never run project code.
import { audit } from "../../../skills/mergeproof/scripts/audit.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const pins = JSON.parse(
  readFileSync(new URL("../../bench/merges.json", import.meta.url)),
);
const [, , cache, output, shard = "0", shards = "1"] = process.argv;
assert(
  Number.isInteger(+shards) &&
    Number.isInteger(+shard) &&
    +shard >= 0 &&
    +shard < +shards,
);
mkdirSync(output, { recursive: true });
for (const [index, { project, merges }] of pins.entries()) {
  if (index % +shards !== +shard) continue;
  const cwd = resolve(cache, project.replace("/", "--"));
  for (const [actual, target, source] of merges) {
    const report = audit(source, target, { actual, cwd, deep: true });
    const tree = execFileSync("git", ["rev-parse", actual + "^{tree}"], {
      cwd,
      encoding: "utf8",
    }).trim();
    for (const view of report.baseReports ?? [report])
      assert.equal(view.tree, tree);
    writeFileSync(
      join(output, actual + ".json.gz"),
      gzipSync(JSON.stringify(report)),
      { flag: "wx" },
    );
  }
  console.log(project, merges.length);
}

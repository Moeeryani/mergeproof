import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { audit } from "../../skills/mergeproof/scripts/audit.mjs";
const cwd = join(process.argv[2], "laravel--sanctum");
const git = (...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const actual = "91e51b8cc59eeb3fbb95e5de99e18c5fb76e751b";
const fix = "30768d437e8d858ba73999ffc2194820a16a4d6c";
const file = "tests/HasApiTokensTest.php";
const [target, source] = git("show", "-s", "--format=%P", actual).split(" ");
const r = audit(source, target, { cwd, actual, deep: true });
assert.equal(git("rev-parse", fix + "^"), actual);
assert.ok(r.conflicts.includes(file));
assert.ok(
  r.findings.some(
    (f) => f.rule === "committed-conflict" && f.file === file && f.line === 5,
  ),
);
const original = git("show", actual + ":" + file).split("\n");
const markers = ["<<<<<<< HEAD", "=======", ">>>>>>> 2.x"];
assert.deepEqual(
  original.filter((x) => markers.includes(x)),
  markers,
);
assert.equal(
  original.filter((x) => !markers.includes(x)).join("\n"),
  git("show", fix + ":" + file),
);
assert.ok(
  !audit(fix, actual, { cwd, deep: true }).findings.some(
    (f) => f.rule === "committed-conflict",
  ),
);
console.log("Verified recorded conflict markers and subsequent repair");

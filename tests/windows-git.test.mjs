import test from "node:test";
import assert from "node:assert/strict";
import { gitBinary } from "../skills/mergeproof/scripts/git-session.mjs";

const root = "C:\\Program Files";
const prefix = root + "\\Git";
const cmd = prefix + "\\cmd";
const direct = prefix + "\\mingw64\\bin\\git.exe";
function resolve(path, files, platform = "win32") {
  return gitBinary({ ProgramFiles: root, Path: path }, platform, file => {
    if (!files.has(file)) throw Object.assign(Error("missing"), { code: "ENOENT" });
    return files.get(file);
  });
}
const wrapper = cmd + "\\git.exe";
const both = new Map([[wrapper, wrapper], [direct, direct]]);
test("standard Git for Windows bypasses its wrapper without changing PATH", () => {
  assert.equal(resolve('C:\\Tools;"' + cmd + '"', both), direct);
  assert.equal(resolve(cmd, both, "linux"), "git");
});
test("respect earlier Git installations, relative search paths and missing binaries", () => {
  const extra = "C:\\Portable\\git.exe";
  assert.equal(resolve("C:\\Portable;" + cmd, new Map([...both, [extra, extra]])), "git");
  assert.equal(resolve(".;" + cmd, both), "git");
  assert.equal(resolve(cmd, new Map([[wrapper, wrapper]])), "git");
  assert.equal(resolve(cmd, new Map([[direct, direct]])), "git");
  assert.equal(resolve(cmd, new Map([...both, [direct, extra]])), "git");
  assert.equal(resolve(cmd, new Map([...both, [wrapper, extra]])), "git");
});

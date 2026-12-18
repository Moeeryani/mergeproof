import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { repo } from "../benchmark/fixtures.mjs";

test("fixture commits keep Git maintenance disabled locally", (t) => {
  const f = repo();
  t.after(f.close);
  f.branches({ a: "base" }, { a: "target" }, { b: "source" });
  assert.equal(f.git("config", "--local", "--bool", "maintenance.auto"), "false");
});

for (const [name, settings, message] of [
  ["remote engine", { DOCKER_HOST: "tcp://example.invalid:2375" }, /local Unix/],
  ["context override", { DOCKER_CONTEXT: "unreviewed" }, /DOCKER_CONTEXT/],
  ["missing engine", { PATH: "" }, /docker.*ENOENT/],
]) {
  test("Docker release check stops before running tests on " + name, () => {
    const check = spawnSync(process.execPath, ["scripts/test-docker.mjs"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: {
        ...process.env,
        DOCKER_HOST: "unix:///nonexistent.sock",
        DOCKER_CONTEXT: "",
        ...settings,
      },
      encoding: "utf8",
    });
    assert.ifError(check.error);
    assert.equal(check.status, 1);
    assert.match(check.stderr, message);
    assert.equal(check.stdout, "");
  });
}

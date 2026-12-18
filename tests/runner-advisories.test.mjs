import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  advisoryIndex,
  compareInventory,
} from "../scripts/check-runner-advisories.mjs";

const feed = (reponame, name, secfixes) => ({
  reponame,
  distroversion: "v3.25",
  packages: [{ pkg: { name, secfixes } }],
});
const feeds = {
  main: feed("main", "busybox", { "1.38.0-r13": ["issue-a"] }),
  community: feed("community", "php85", { "8.5.14-r0": ["issue-b"] }),
};
const index = advisoryIndex("v3.25", feeds);
const busybox = "P:busybox\nV:1.38.0-r9";
const php = "P:php85-dom\nV:8.5.14-r0\no:php85";

test("Alpine checks map subpackages to origins and report unmatched inventory", () => {
  const inventory = [
    busybox,
    "P:busybox-binsh\nV:1.38.0-r9\no:busybox",
    php,
    "P:other\nV:2",
  ].join("\n\n");
  const result = compareInventory(inventory, index, (checks) => {
    assert.deepEqual(
      checks.map((c) => [c.version, c.fixed]),
      [
        ["1.38.0-r9", "1.38.0-r13"],
        ["8.5.14-r0", "8.5.14-r0"],
      ],
    );
    return ["<", "="];
  });
  assert.equal(result.packages, 4);
  assert.equal(result.origins, 3);
  assert.equal(result.thresholds, 2);
  assert.deepEqual(result.unmatched, [{ origin: "other", version: "2" }]);
  assert.deepEqual(result.belowFixed, [
    {
      origin: "busybox",
      version: "1.38.0-r9",
      fixed: "1.38.0-r13",
      advisories: ["issue-a"],
    },
  ]);
  assert.deepEqual(compareInventory(php, index, () => [">"]).belowFixed, []);
});

test("wrong releases, incomplete feeds and partial version results cannot pass", () => {
  assert.throws(() => advisoryIndex("v3.24", feeds), /Wrong Alpine release/);
  assert.throws(
    () => advisoryIndex("v3.25", { main: feeds.main }),
    /Wrong Alpine repository/,
  );
  assert.throws(
    () =>
      advisoryIndex("v3.25", {
        ...feeds,
        community: { ...feeds.community, packages: [] },
      }),
    /Empty feed/,
  );
  assert.throws(
    () => compareInventory("P:busybox", index, () => []),
    /Invalid Alpine inventory/,
  );
  assert.throws(
    () => compareInventory("P:other\nV:1", index, () => []),
    /No matching/,
  );
  assert.throws(() => compareInventory(busybox, index, () => []), /Partial/);
  assert.throws(
    () => compareInventory(busybox, index, () => ["?"]),
    /Invalid apk result/,
  );
  assert.throws(
    () => compareInventory(busybox + "\nV:1 2", index, () => []),
    /Invalid APK version/,
  );
});

test("the advisory checker rejects remote Docker contexts before loading files", () => {
  const script = fileURLToPath(
    new URL("../scripts/check-runner-advisories.mjs", import.meta.url),
  );
  for (const [DOCKER_HOST, DOCKER_CONTEXT] of [
    ["tcp://example.invalid", ""],
    ["unix:///var/run/docker.sock", "remote"],
  ]) {
    const result = spawnSync(process.execPath, [script, "absent", "absent"], {
      env: { ...process.env, DOCKER_HOST, DOCKER_CONTEXT },
      encoding: "utf8",
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /local Unix socket/);
    assert.equal(result.stdout, "");
  }
});

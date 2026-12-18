// Compare reviewed Alpine runners with two locally supplied Alpine SecDB feeds.
// No repository files, network, host mounts or privileges enter the containers.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImages } from "./runner-images.mjs";

export function advisoryIndex(release, feeds) {
  const fixes = new Map();
  for (const repo of ["main", "community"]) {
    const data = feeds[repo];
    assert.equal(data?.reponame, repo, "Wrong Alpine repository for " + repo);
    assert.equal(
      data.distroversion,
      release,
      "Wrong Alpine release for " + repo,
    );
    assert(Array.isArray(data.packages) && data.packages.length, "Empty feed");
    for (const { pkg } of data.packages) {
      assert(pkg.name && typeof pkg.name === "string");
      assert(
        pkg.secfixes &&
          typeof pkg.secfixes === "object" &&
          !Array.isArray(pkg.secfixes),
      );
      if (!fixes.has(pkg.name)) fixes.set(pkg.name, new Map());
      const versions = fixes.get(pkg.name);
      for (const [version, ids] of Object.entries(pkg.secfixes)) {
        assert(Array.isArray(ids) && ids.every((id) => typeof id === "string"));
        if (!versions.has(version)) versions.set(version, new Set());
        for (const id of ids) versions.get(version).add(id);
      }
    }
  }
  return fixes;
}

export function compareInventory(database, fixes, compare) {
  const origins = new Map();
  const entries = database.trim().split(/\n\n+/);
  for (const record of entries) {
    const fields = new Map();
    for (const line of record.split("\n")) {
      if (/^[PVo]:/.test(line)) fields.set(line[0], line.slice(2));
    }
    const origin = fields.get("o") ?? fields.get("P");
    const version = fields.get("V");
    assert(fields.get("P") && origin && version, "Invalid Alpine inventory");
    origins.set(origin + "\n" + version, { origin, version });
  }
  const checks = [];
  const unmatched = [];
  for (const item of origins.values()) {
    const versions = fixes.get(item.origin);
    if (!versions?.size) {
      unmatched.push(item);
      continue;
    }
    for (const [fixed, ids] of versions) {
      for (const value of [item.version, fixed])
        assert.match(value, /^[0-9][a-zA-Z0-9.+_~-]*$/, "Invalid APK version");
      checks.push({ ...item, fixed, advisories: [...ids] });
    }
  }
  assert(checks.length, "No matching Alpine fix records");
  const results = compare(checks);
  assert.equal(results.length, checks.length, "Partial apk comparison");
  assert(
    results.every((value) => ["<", "=", ">"].includes(value)),
    "Invalid apk result",
  );
  return {
    packages: entries.length,
    origins: origins.size,
    thresholds: checks.length,
    unmatched,
    belowFixed: checks.filter((_, i) => results[i] === "<"),
  };
}

function inspect(image, feeds) {
  const run = (script, input = "") =>
    execFileSync(
      "docker",
      [
        "run",
        "--rm",
        "-i",
        "--pull=never",
        "--network=none",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--user=65534:65534",
        "--pids-limit=64",
        "--memory=256m",
        "--cpus=1",
        "--entrypoint=/bin/sh",
        image,
        "-ec",
        script,
      ],
      { encoding: "utf8", input, timeout: 60000 },
    );
  const raw = run("cat /etc/alpine-release /lib/apk/db/installed");
  const [line, branch] = raw.match(/^(\d+\.\d+)\.\d+\n/) ?? [];
  assert(branch, "Missing Alpine release");
  const fixes = advisoryIndex("v" + branch, feeds);
  // Values go through stdin as data. Alpine handles revisions and prereleases.
  const result = compareInventory(raw.slice(line.length), fixes, (checks) =>
    run(
      'while read -r installed fixed; do apk version -t "$installed" "$fixed"; done',
      checks.map(({ version, fixed }) => version + " " + fixed + "\n").join(""),
    )
      .trim()
      .split("\n"),
  );
  return { image, alpine: line.trim(), ...result };
}

function main() {
  if (process.argv.length !== 4)
    throw Error("Supply main.json and community.json from Alpine SecDB");
  if (
    process.env.DOCKER_CONTEXT ||
    !process.env.DOCKER_HOST?.startsWith("unix:///")
  )
    throw Error(
      "Set DOCKER_HOST to a local Unix socket and unset DOCKER_CONTEXT",
    );
  const feeds = {},
    sha256 = {};
  for (const [i, name] of ["main", "community"].entries()) {
    const bytes = readFileSync(process.argv[2 + i]);
    sha256[name] = createHash("sha256").update(bytes).digest("hex");
    feeds[name] = JSON.parse(bytes);
  }
  const images = [...runnerImages(process.env)].map((image) =>
    inspect(image, feeds),
  );
  console.log(JSON.stringify({ sha256, images }, null, 2));
  if (images.some((row) => row.belowFixed.length)) process.exitCode = 1;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

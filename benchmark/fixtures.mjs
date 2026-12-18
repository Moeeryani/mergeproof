import { removeTemp } from "../skills/mergeproof/scripts/cleanup.mjs";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
export function repo() {
  const cwd = mkdtempSync(path.join(tmpdir(), "mp-case-"));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
  );
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_DATE: "2025-01-01T00:00:00Z",
    GIT_COMMITTER_DATE: "2025-01-01T00:00:00Z",
  });
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd, env, encoding: "utf8", stdio: "pipe" },
    ).trim();
  git("init", "--quiet", "--template=", "-b", "main");
  // Disposable repositories need no background work. Detached maintenance can
  // outlive the fixture and accumulate on hosts whose PID 1 never waits.
  git("config", "--local", "maintenance.auto", "false");
  function commit(message, files) {
    for (const [name, data] of Object.entries(files)) {
      const file = path.join(cwd, name);
      mkdirSync(path.dirname(file), { recursive: true });
      if (data === null) rmSync(file);
      else
        writeFileSync(
          file,
          typeof data === "string"
            ? data
            : JSON.stringify(data, null, 2) + "\n",
        );
    }
    git("add", "-A");
    git("commit", "-qm", message, "--allow-empty");
  }
  function branches(base, left, right) {
    commit("base", base);
    git("switch", "-qc", "feature");
    commit("incoming", right);
    git("switch", "-q", "main");
    commit("target", left);
  }
  return {
    cwd,
    git,
    commit,
    branches,
    close: () => removeTemp(cwd),
  };
}
// Domains supply a concrete observable and independent runtime predicate.
export const domains = [
  ["checkout", "charge", "limit", "lte"],
  ["jobs", "lease", "timeout", "lte"],
  ["api", "fields", "accepted", "subset"],
  ["storage", "columns", "available", "subset"],
  ["navigation", "routes", "destination", "contains"],
  ["events", "versions", "version", "contains"],
  ["currency", "units", "expected", "equal"],
  ["translation", "locale", "requested", "equal"],
  ["queues", "outbox", "inbox", "different"],
  ["cache", "namespace", "reserved", "different"],
];
export function scenario(domain, i) {
  const [id, x, y, op] = domain;
  const safe = i >= 8;
  const n = 100 + i * 10;
  const a = id + "-a" + i,
    b = id + "-b" + i,
    c = id + "-c" + i;
  // Each tuple holds base left/right, updated target left, updated source right and repair.
  const tuple = {
    lte: [n, n + 8, n + 6, safe ? n + 7 : n + 2, n + 8],
    subset: [[a], [a, b], [a, b], safe ? [a, b, c] : [a, c], [a, b, c]],
    contains: [[a, b], a, safe ? [a, b, c] : [a, c], b, a],
    equal: [a, a, a, safe ? a : b, a],
    different: [a, b, c, safe ? a : c, b],
  }[op];
  const [u, v, w, z, repair] = tuple;
  const L = "consumer.json",
    R = "provider.json";
  const left = (value) => ({
    [L]: { [x]: value, revision: value === u ? 1 : 2 },
  });
  const right = (value) => ({ [R]: { [y]: value } });
  const policy = {
    rules: [
      {
        id,
        op,
        left: { file: L, pointer: "/" + x },
        right: { file: R, pointer: "/" + y },
      },
    ],
  };
  const vault = repo();
  try {
    vault.branches(
      { ...left(u), ...right(v), ".mergeproof.json": policy },
      { ...left(w), [L]: { [x]: w, revision: 2 } },
      right(z),
    );
    const oracle = (ref) => {
      const value = (file, key) =>
        JSON.parse(vault.git("show", ref + ":" + file))[key];
      const l = value(L, x),
        r = value(R, y);
      switch (id) {
        case "checkout":
        case "jobs":
          return r - l >= 0;
        case "api":
        case "storage":
          return l.filter((k) => !new Set(r).has(k)).length === 0;
        case "navigation":
        case "events":
          return l.indexOf(r) !== -1;
        case "currency":
        case "translation":
          return String(l) === String(r);
        default:
          return String(l) !== String(r);
      }
    };
    return {
      ...vault,
      id: id + "-" + i,
      oracle,
      repair: () => vault.commit("restore contract", right(repair)),
    };
  } catch (e) {
    vault.close();
    throw e;
  }
}

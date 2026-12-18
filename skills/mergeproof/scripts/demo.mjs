import { removeTemp } from "./cleanup.mjs";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { audit } from "./audit.mjs";
export function demo({ counterexamples = false, impact = false } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "mergeproof-demo-"));
  try {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")),
    );
    Object.assign(env, {
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z",
      GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z",
    });
    const git = (...args) =>
      execFileSync(
        "git",
        [
          "-c",
          "core.hooksPath=/dev/null",
          "-c",
          "user.name=MergeProof",
          "-c",
          "user.email=demo@example.invalid",
          ...args,
        ],
        { cwd, env, stdio: "pipe" },
      );
    const commit = (msg, data) => {
      for (const [f, s] of Object.entries(data))
        writeFileSync(join(cwd, f), s + "\n");
      git("add", "-A");
      git("commit", "-qm", msg);
    };
    git("init", "-q", "--template=", "-b", "main");
    git("config", "--local", "maintenance.auto", "false");
    commit("Initial checkout", {
      "cart.ts": "export const charge = 100",
      "provider.ts": "export const limit = 108",
      "checkout.ts":
        'import {charge} from "./cart"; import {limit} from "./provider";\nif (charge > limit) throw Error("Over limit")',
    });
    git("switch", "-qc", "feature");
    commit("Change provider", { "provider.ts": "export const limit = 102" });
    git("switch", "-q", "main");
    commit("Change cart", { "cart.ts": "export const charge = 106" });
    const r = audit("feature", "main", {
      cwd,
      deep: true,
      counterexamples,
      impact,
    });
    git("switch", "-q", "feature");
    commit("Restore headroom", {
      "provider.ts": "export const limit = 108 // confirmed",
    });
    const fixed = audit("feature", "main", { cwd, deep: true });
    r.demo = {
      scenario: "Cart charge 100 → 106, provider limit 108 → 102",
      repair: "Restore the provider limit to 108",
      verified:
        r.findings.some((f) => f.rule === "source-constraint") &&
        fixed.semantic.rules.some((x) => x.states.candidate === "pass") &&
        !fixed.findings.length,
    };
    if (!r.demo.verified) throw Error("Demo verification failed");
    return r;
  } finally {
    removeTemp(cwd);
  }
}

import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

// These tests inspect Git objects. Git for Windows checks links out as text
// when the account cannot create OS symlinks. Preserve mode 120000 in Git.
export function trackedLink(repo, name, target) {
  const file = join(repo.cwd, name);
  if (process.platform !== "win32") return symlinkSync(target, file);
  repo.git("config", "core.symlinks", "false");
  writeFileSync(file, target);
  const oid = repo.git("hash-object", "-w", "--no-filters", name);
  repo.git("update-index", "--add", "--cacheinfo", "120000", oid, name);
  assert.match(repo.git("ls-files", "--stage", name), /^120000 /);
}

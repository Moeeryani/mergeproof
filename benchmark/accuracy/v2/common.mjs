import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { repo } from "../../fixtures.mjs";

export const sha = data => createHash("sha256").update(data).digest("hex");
export const local = name => new URL(name, import.meta.url);
export const read = name => readFileSync(local(name), "utf8").replaceAll("\r\n", "\n");
export const digest = "ecbe01c741c9168982cd0a53aa8d3757ae46b002dd05563365f78455971dd447";

export function build(input) {
  const f = repo();
  try {
    f.branches(input.base, input.target, input.source);
    const target = f.git("rev-parse", "main"), source = f.git("rev-parse", "feature");
    const base = f.git("merge-base", target, source);
    const tree = f.git("merge-tree", "--write-tree", target, source);
    assert.match(tree, /^[0-9a-f]{40}$/);
    return { f, refs: { base, target, source, tree } };
  } catch (e) {
    f.close();
    throw e;
  }
}

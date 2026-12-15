import { execFileSync } from "node:child_process";
// Require a local checkout of the base repository. Metadata lookup never checks out or runs PR code.
export function pullRequest(id) {
  if (!/^[1-9][0-9]*$/.test(id)) throw Error("Use a numeric PR ID");
  const gh = (...args) =>
    execFileSync("gh", args, { encoding: "utf8", stdio: "pipe" }).trim();
  const base = gh(
    "repo",
    "view",
    "--json",
    "nameWithOwner",
    "--jq",
    ".nameWithOwner",
  );
  const query = () =>
    JSON.parse(
      gh("pr", "view", id, "--repo", base, "--json", "baseRefOid,headRefOid"),
    );
  const { baseRefOid, headRefOid } = query();
  for (const oid of [baseRefOid, headRefOid]) {
    if (!/^[a-f0-9]{40}$/.test(oid)) throw Error("Missing GitHub revision");
    try {
      execFileSync("git", ["cat-file", "-e", oid + "^{commit}"], {
        stdio: "pipe",
        env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
      });
    } catch {
      throw Error(
        "Missing local PR objects. Fetch the base branch and refs/pull/" +
          id +
          "/head from the verified base repository.",
      );
    }
  }
  return {
    source: headRefOid,
    target: baseRefOid,
    verify() {
      const next = query();
      if (next.baseRefOid !== baseRefOid || next.headRefOid !== headRefOid)
        throw Error("PR changed during inspection. Retry.");
    },
  };
}

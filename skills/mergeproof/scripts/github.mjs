// GitHub.com only. The destination must come from the caller, never a PR file,
// remote URL, repository config, event payload or a report on disk.
import { execFileSync } from "node:child_process";
import { counts, overview, signals } from "./review.mjs";
import { runner, localEnv } from "./git-session.mjs";

function api(path, data) {
  const args = ["api", "--hostname", "github.com", path];
  if (data) args.push("--method", "POST", "--input", "-", "--silent");
  try {
    const raw = execFileSync("gh", args, {
      input: data ? JSON.stringify(data) : undefined,
      encoding: "utf8",
      stdio: "pipe",
      timeout: 30000,
    });
    if (!data) return JSON.parse(raw);
  } catch {
    throw Error(
      data
        ? "GitHub write failed. Check the PR before retrying."
        : "Cannot verify GitHub PR metadata.",
    );
  }
}

export function writablePR(repo, id) {
  if (
    !/^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/i.test(repo) ||
    ["..", "."].includes(repo.split("/")[1]) ||
    !/^[1-9]\d*$/.test(id)
  )
    throw Error("Expected pr NUMBER and --repo OWNER/NAME");
  const root = "repos/" + repo;
  function inspect() {
    const pr = api(root + "/pulls/" + id);
    const { head, base } = pr;
    if (
      pr.state !== "open" ||
      String(pr.number) !== id ||
      !Number.isSafeInteger(base?.repo?.id) ||
      base.repo.id !== head?.repo?.id ||
      ![head, base].every(
        (x) =>
          x.repo.full_name?.toLowerCase() === repo.toLowerCase() &&
          typeof x.sha === "string" &&
          /^[a-f0-9]{40}$/.test(x.sha),
      )
    )
      throw Error(
        "Posting requires an open same-repository PR with verified revisions. Forks are read-only.",
      );
    return { source: head.sha, target: base.sha, repository: base.repo.id };
  }
  const start = inspect();
  function verify() {
    const next = inspect();
    if (
      next.source !== start.source ||
      next.target !== start.target ||
      next.repository !== start.repository
    )
      throw Error("PR changed during inspection. Retry.");
  }
  return {
    ...start,
    verify,
    post(report, payload, options) {
      if (report.source !== start.source || report.target !== start.target)
        throw Error("Unexpected PR comparison");
      if (options["post-check"]) {
        verify();
        api(root + "/check-runs", payload.check);
        console.error("Created GitHub Check for " + start.source);
      }
      if (options["post-comment"]) {
        verify();
        api(root + "/issues/" + id + "/comments", payload.comment);
        console.error("Posted GitHub PR comment for " + start.source);
      }
    },
  };
}

// Only anchor annotations to unchanged-from-head files in a single-base
// simulation. Never send raw diagnostic text, source values or gap details.
export function githubPayload(r) {
  const o = overview(r);
  const changed = new Set(r.targetChanges);
  const annotations = [];
  if (r.tree && !r.mergeBases && !r.recorded) {
    const git = runner(process.cwd(), localEnv());
    const paths = new Set(
      git("ls-tree", "-r", "-z", "--name-only", r.source).split("\0"),
    );
    for (const s of signals(r)) {
      if (
        s.suppressed ||
        !s.file ||
        !paths.has(s.file) ||
        changed.has(s.file) ||
        !Number.isSafeInteger(s.line) ||
        s.line < 1 ||
        /[\p{Cc}\p{Bidi_Control}\\]/u.test(s.file)
      )
        continue;
      const label = /^[\w.-]{1,80}$/.test(s.rule) ? s.rule : "MergeProof";
      annotations.push({
        path: s.file,
        start_line: s.line,
        end_line: s.line,
        annotation_level: s.severity === "error" ? "failure" : "warning",
        title: label,
        message:
          s.evidence +
          " · " +
          s.attribution +
          " · Review the simulated merge locally.",
      });
      if (annotations.length === 50) break;
    }
  }
  const title = "MergeProof · " + o.verdict;
  const summary = [
    "Source `" + o.source + "` → target `" + o.target + "`",
    counts(o) + ".",
    o.manual +
      " manual checks remain. Review the full local report before merging.",
  ].join("\n\n");
  return {
    comment: { body: "## " + title + "\n\n" + summary },
    check: {
      name: "MergeProof",
      head_sha: r.source,
      status: "completed",
      conclusion: {
        PASS: "success",
        REVIEW: "neutral",
        BLOCK: "failure",
        CONFLICT: "failure",
        INCOMPLETE: "action_required",
      }[o.verdict],
      output: {
        title,
        summary:
          summary +
          "\n\n" +
          annotations.length +
          " of " +
          (o.errors + o.warnings) +
          " active findings annotated on the head commit.",
        annotations,
      },
    },
  };
}

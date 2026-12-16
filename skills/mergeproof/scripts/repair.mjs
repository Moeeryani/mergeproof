import { execFileSync } from "node:child_process";
import { withRepository } from "./git-session.mjs";
import { snapshots } from "./objects.mjs";
import { appTest } from "./app-regression.mjs";
import { runSnapshots } from "./runtime.mjs";
import { propose } from "./repair-json.mjs";
import { advise } from "./repair-ai.mjs";

const expected = {
  base: "pass",
  target: "pass",
  source: "pass",
  candidate: "fail",
  repaired: "pass",
};
export function classifyRepair({ states, attempts }, repeat) {
  for (const name of Object.keys(expected)) {
    if (states[name] === "unstable" || new Set(attempts[name]).size > 1)
      return "unstable";
  }
  if (
    Object.keys(expected).some(
      (name) =>
        !["pass", "fail"].includes(states[name]) ||
        attempts[name]?.length !== repeat ||
        !attempts[name].every((v) => v === states[name]),
    )
  )
    return "incomplete";
  return Object.entries(expected).every(([k, v]) => states[k] === v)
    ? "verified"
    : "rejected";
}

function localEngine() {
  const host =
    process.env.DOCKER_HOST ||
    execFileSync(
      "docker",
      ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
      { encoding: "utf8", timeout: 5000, stdio: "pipe" },
    ).trim();
  if (process.env.DOCKER_CONTEXT || !/^unix:\/\/\//.test(host))
    throw Error(
      "Verification needs a reviewed local Unix Docker socket without a context override",
    );
  return host;
}
function select(r, id) {
  if (!r.tree || r.mergeBases)
    throw Error("Repair requires a clean merge and one base");
  const eligible = (r.probes ?? []).filter(
    ({ id: name, states: s, op }) =>
      (id === undefined || name === id) &&
      ["lte", "subset", "contains"].includes(op) &&
      s.base === "pass" &&
      s.target === "pass" &&
      s.source === "pass" &&
      s.candidate === "mismatch",
  );
  if (eligible.length !== 1)
    throw Error(
      "Select one merge-induced lte, subset or contains mismatch with --rule ID",
    );
  return eligible[0];
}
function preview(session, inspect, source, target, options, advice, previous) {
  const { git, temp, env, pin, commit } = session;
  const a = pin(target),
    b = pin(source);
  if (previous && (previous.target !== a || previous.source !== b))
    throw Error("Revision moved during model request");
  const scan = { impact: true, evidence: true };
  const before = inspect(session, b, a, scan);
  const probe = select(before, options.rule);
  const store = snapshots(git, temp, env, before);
  const refs = {
    base: before.base,
    target: a,
    source: b,
    candidate: before.tree,
  };
  const policies = Object.values(refs).map((ref) =>
    store.tree(ref).get(".mergeproof.json"),
  );
  if (
    !policies.every((p) => p?.mode.startsWith("100") && p.id === policies[0].id)
  )
    throw Error(
      "Repair requires the same regular policy file across all snapshots",
    );
  const { edit, updated, compatible } = propose(
    store,
    before,
    probe,
    advice?.capacity,
  );
  const test = appTest(probe, options.runner, options.adapter);
  if (
    test.adapter &&
    !Object.values(refs).every((ref) =>
      store.tree(ref).get(test.adapter)?.mode.startsWith("100"),
    )
  )
    throw Error("Application adapter missing from a snapshot");
  const { mode } = store.tree(before.tree).get(edit.file);
  const id = git
    .input(updated, "hash-object", "-w", "--no-filters", "--stdin")
    .trim();
  git("read-tree", before.tree);
  git.input(
    mode + " " + id + "\t" + edit.file + "\0",
    "update-index",
    "-z",
    "--index-info",
  );
  const tree = git("write-tree").trim();
  const patch = git(
    "diff",
    "--text",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    before.tree,
    tree,
    "--",
    edit.file,
  );
  if (!patch || tree === before.tree) throw Error("No repair produced");
  // Compare the exact proposed tree with both original parents and the same
  // base. A second ordinary merge could silently discard the proposed edit.
  const after = inspect(session, b, a, scan, { recorded: commit(tree, a, b) });
  const prior = new Set(before.decision.signals.map((s) => s.fingerprint));
  const added = after.decision.signals.filter((s) => !prior.has(s.fingerprint));
  const failed = after.probes
    .filter((p) => p.states.candidate !== "pass")
    .map((p) => p.id);
  const result = {
    version: before.version,
    source: b,
    target: a,
    base: before.base,
    rule: probe.id,
    op: probe.op,
    edit,
    patch,
    test,
    compatible,
    added,
    failed,
    advice,
    before: summary(before),
    after: summary(after),
    status: "preview",
    verdict: "REVIEW",
  };
  if (
    failed.length ||
    added.length ||
    !Object.values(compatible).every(Boolean) ||
    after.verdict === "BLOCK"
  ) {
    result.status = "rejected";
    result.verdict = "BLOCK";
  } else if (
    !before.decision.coverage.complete ||
    !after.decision.coverage.complete
  ) {
    result.status = "incomplete";
    result.verdict = "INCOMPLETE";
  } else if (options.verify) {
    const repeat = options.repeat ?? 2;
    result.runtime = runSnapshots(
      store,
      { ...refs, repaired: tree },
      test.file,
      {
        runner: test.runner,
        image: options.image,
        repeat,
        host: localEngine(),
      },
      test.code,
    );
    result.status = classifyRepair(result.runtime, repeat);
    result.verdict =
      result.status === "verified"
        ? after.verdict
        : result.status === "rejected"
          ? "BLOCK"
          : "INCOMPLETE";
  }
  if (pin(target) !== a || pin(source) !== b)
    throw Error("Revision moved during repair inspection");
  return result;
}
function summary(r) {
  return {
    tree: r.tree,
    verdict: r.verdict,
    coverage: r.decision.coverage,
    gaps: r.gaps,
    signals: r.decision.signals,
    findings: r.findings,
    probes: r.probes,
  };
}
export async function repairPlan(source, target, options = {}, inspect) {
  const { cwd = process.cwd(), verify = false, repeat, image, ai } = options;
  if (
    typeof verify !== "boolean" ||
    (!verify && (repeat !== undefined || image !== undefined))
  )
    throw Error("Runtime options require explicit --verify");
  if (repeat !== undefined && ![2, 3].includes(repeat))
    throw Error("Repair verification requires 2 or 3 attempts");
  const run = (opts, advice, prior) =>
    withRepository(cwd, (s) =>
      preview(s, inspect, source, target, opts, advice, prior),
    );
  if (ai === undefined) return run(options);
  // Do not hold a temporary repository open across an asynchronous request.
  const first = run({ ...options, verify: false });
  const advice = await advise(first, ai);
  return run(options, advice, first);
}

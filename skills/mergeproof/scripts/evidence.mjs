import { createHash } from "node:crypto";

const snapshots = ["base", "target", "source", "candidate"];
const good = new Set(["pass", "one", "single", "present"]);
const bad = new Set(["fail", "mismatch", "duplicate", "split", "missing"]);

// Classify one fixed predicate. An absent declaration generally says nothing
// about behavior. For uniqueness, zero owners does satisfy the predicate.
export function attribution(states) {
  if (!states) return "unknown";
  const bits = snapshots.map((key) => {
    const value = states[key];
    if (good.has(value)) return false;
    if (bad.has(value)) return true;
    if (value === "absent" && states.candidate === "duplicate") return false;
    return null;
  });
  if (bits.includes(null)) return "unknown";
  const [base, target, source, candidate] = bits;
  if (!candidate) {
    if (target || source) return "masked";
    return base ? "resolved" : "passing";
  }
  if (!target && !source) return base ? "reintroduced" : "merge-induced";
  if (target !== source) return target ? "target-specific" : "source-specific";
  return base ? "pre-existing" : "both-parents";
}

function repeated(runtime) {
  return snapshots.every((key) => {
    const runs = runtime.attempts?.[key];
    return (
      runs?.length >= 2 &&
      ["pass", "fail"].includes(runtime.states[key]) &&
      runs.every((value) => value === runtime.states[key])
    );
  });
}

// Require matching code and runner and repeatable outcomes in distinct images.
// An unstable result in one image alone cannot establish environment sensitivity.
export function compareEnvironments(a, b) {
  const x = a.runtime,
    y = b.runtime;
  if (
    !x ||
    !y ||
    !x.image ||
    !y.image ||
    x.image.split("@").at(-1) === y.image.split("@").at(-1) ||
    !x.test ||
    x.test !== y.test ||
    !x.runner ||
    x.runner !== y.runner ||
    !["base", "target", "source", "tree"].every((k) => a[k] && a[k] === b[k]) ||
    !repeated(x) ||
    !repeated(y)
  )
    return "unknown";
  return snapshots.some((key) => x.states[key] !== y.states[key])
    ? "environment-dependent"
    : "consistent";
}

function fingerprint(f) {
  // Deliberately omit revision IDs and ancestor membership. Changed locations,
  // observations or messages invalidate a suppression conservatively.
  const { observedAgainst, ...fields } = f;
  const canonical = JSON.stringify(fields, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, value[k]]),
        )
      : value,
  );
  return createHash("sha256")
    .update("mp1:" + canonical)
    .digest("hex");
}

function grade(f, views) {
  if (!f.states)
    return ["committed-conflict", "route-removed"].includes(f.rule)
      ? "E2"
      : "E1";
  if (attribution(f.states) === "unknown") return "E0";
  const same = (states) => snapshots.every((k) => states[k] === f.states[k]);
  const grades = views.map((view) => {
    const runtime = view.runtime;
    if (
      f.rule === "runtime-test" &&
      runtime?.test === f.file &&
      same(runtime.states)
    )
      return repeated(runtime) ? "E4" : "E3";
    return view.probes?.some((p) => p.id === f.rule && same(p.states))
      ? "E3"
      : "E2";
  });
  return grades.sort()[0];
}

function coverage(view) {
  const s = view.semantic;
  const counts = {
    skipped: s?.skipped ?? 0,
    diagnostics: s?.diagnostics?.length ?? 0,
    excluded: s?.nonModules?.length ?? 0,
    recovered: s?.legacyPrint?.length ?? 0,
    discoverySkipped: view.discovery?.skipped ?? 0,
    unresolved:
      s?.rules?.filter((rule) => rule.states.candidate === "unknown").length ??
      0,
    // Existing reports retain at most 200 source rules. At the cap we cannot
    // distinguish exactly 200 from omitted observations.
    ruleLimit: s?.rules?.length >= 200 ? 1 : 0,
  };
  return {
    base: view.base,
    complete:
      !!view.tree && !view.gaps.length && !Object.values(counts).some(Boolean),
    gaps: view.gaps.length,
    parsed: s?.parsed ?? null,
    runtime: view.runtime?.classification ?? "not-run",
    probes: view.probes?.length ?? 0,
    ...counts,
  };
}

function comparisons(view) {
  const rows = [];
  const add = (kind, id, states) =>
    rows.push({
      base: view.base,
      kind,
      id,
      attribution: attribution(states),
      states,
    });
  for (const p of view.probes ?? []) add("probe", p.id, p.states);
  for (const p of view.semantic?.rules ?? [])
    add("source", p.file + ":" + p.line, p.states);
  for (const p of view.discovery?.suggestions ?? [])
    add("suggestion", p.id, p.states);
  for (const p of view.impact?.checks ?? [])
    add(
      "impact",
      JSON.stringify([p.rule, p.kind, p.name, p.file, p.detail]),
      p.states,
    );
  if (view.runtime) add("runtime", view.runtime.test, view.runtime.states);
  return rows;
}

export function validatePolicy(policy) {
  if (
    !policy ||
    typeof policy !== "object" ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(policy)) ||
    Object.keys(policy).some(
      (k) => !["blockOnReview", "suppress"].includes(k),
    ) ||
    ("blockOnReview" in policy && typeof policy.blockOnReview !== "boolean") ||
    ("suppress" in policy &&
      (!Array.isArray(policy.suppress) ||
        policy.suppress.some(
          (id) => typeof id !== "string" || !/^[0-9a-f]{64}$/.test(id),
        )))
  )
    throw Error(
      "Invalid evidence policy. Expected blockOnReview and/or exact SHA-256 suppressions.",
    );
}

export function evaluate(report, policy = {}) {
  validatePolicy(policy);
  const views = report.baseReports ?? [report];
  const scope = views.map(coverage);
  const suppress = new Set(policy.suppress);
  const groups = new Map();
  for (const [index, f] of report.findings.entries()) {
    const id = fingerprint(f);
    if (!groups.has(id)) {
      const relevant = views.filter(
        (v) => !f.observedAgainst || f.observedAgainst.includes(v.base),
      );
      groups.set(id, {
        fingerprint: id,
        rule: f.rule,
        severity: f.level === "break" ? "error" : "warning",
        evidence: grade(f, relevant),
        attribution: attribution(f.states),
        suppressed: f.level === "review" && suppress.has(id),
        indices: [],
      });
    }
    groups.get(id).indices.push(index);
  }
  const signals = [...groups.values()];
  const active = signals.filter((s) => !s.suppressed);
  // Suppressing an advisory must not turn an unexamined impact scope green.
  if (!active.length) {
    for (const [i, view] of views.entries())
      if (view.impact?.insufficient) scope[i].complete = false;
  }
  const complete = scope.every((item) => item.complete);
  let verdict = "PASS";
  if (!report.tree) verdict = "CONFLICT";
  else if (active.some((s) => s.severity === "error")) verdict = "BLOCK";
  else if (!complete) verdict = "INCOMPLETE";
  else if (active.length) verdict = policy.blockOnReview ? "BLOCK" : "REVIEW";
  return {
    ...report,
    verdict,
    decision: {
      legacyVerdict: report.decision?.legacyVerdict ?? report.verdict,
      blockOnReview: policy.blockOnReview ?? false,
      coverage: { complete, views: scope },
      signals,
      comparisons: views.flatMap(comparisons),
    },
  };
}

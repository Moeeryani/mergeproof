import { setTimeout as delay } from "node:timers/promises";
import { withRepository } from "./git-session.mjs";
import { inventory, snapshotLimits } from "./worktrees.mjs";
import { validatePolicy } from "./evidence.mjs";

const severity = ["PASS", "REVIEW", "INCOMPLETE", "BLOCK", "CONFLICT"];
const worst = (values) =>
  severity[Math.max(0, ...values.map((v) => severity.indexOf(v)))];
const key = (values) => JSON.stringify(values);
const unique = (values) => [...new Set(values)];
const names = (items) => items.map((x) => x.ref);
const maxHeads = 6;
function integer(n, min, max, label) {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw Error("Expected " + label + " in " + min + ".." + max);
  return n;
}
function* permutations(items) {
  if (!items.length) {
    yield [];
    return;
  }
  for (const [i, item] of items.entries())
    for (const tail of permutations(items.filter((_, j) => j !== i)))
      yield [item, ...tail];
}
function groups(inputs) {
  const all = [];
  for (let mask = 1; mask < 2 ** inputs.length; mask++)
    all.push(inputs.filter((_, i) => mask & (1 << i)));
  return all.sort((a, b) => a.length - b.length);
}
function ancestor(git, a, b) {
  try {
    git("merge-base", "--is-ancestor", a, b);
    return true;
  } catch (e) {
    if (e.status === 1) return false;
    throw e;
  }
}
function resolve(session, ref) {
  if (typeof ref !== "string" || !ref || ref.startsWith("-"))
    throw Error("Expected a branch, commit or pr:NUMBER");
  const pr = /^pr:([1-9][0-9]*)$/.exec(ref);
  if (ref.startsWith("pr:") && !pr) throw Error("Expected pr:NUMBER");
  try {
    return session.pin(pr ? "refs/pull/" + pr[1] + "/head" : ref);
  } catch {
    throw Error(
      "Missing local revision " +
        ref +
        (pr ? ". Fetch its PR head first." : ""),
    );
  }
}

// Paths on each side can meet at an unchanged provider several links away.
function dependencies(changed, edges) {
  const next = new Map();
  for (const e of edges) {
    if (!next.has(e.from)) next.set(e.from, new Set());
    next.get(e.from).add(e.to);
  }
  const seen = new Set(changed);
  for (const file of seen) for (const to of next.get(file) ?? []) seen.add(to);
  return seen;
}
function interactions(inputs, edges) {
  const reach = inputs.map((x) => dependencies(x.changed, edges));
  const pairs = [];
  for (let i = 0; i < inputs.length; i++)
    for (let j = i + 1; j < inputs.length; j++) {
      const a = inputs[i],
        b = inputs[j],
        other = new Set(b.changed);
      const overlap = a.changed.filter((f) => other.has(f));
      const direct = new Set(overlap);
      const shared = [...reach[i]]
        .filter((f) => reach[j].has(f) && !direct.has(f))
        .sort();
      if (shared.length || overlap.length)
        pairs.push({ refs: [a.ref, b.ref], overlap, shared });
    }
  return pairs;
}

function simulate(session, inspect, result, options) {
  const { git, commit } = session;
  const { inputs, mode, limits, target } = result;
  const base = target.oid;
  const cache = new Map(),
    links = new Map();
  const prerequisites = [];
  for (const a of inputs) {
    try {
      const bases = git("merge-base", "--all", base, a.oid).trim().split("\n");
      if (bases.length > 8) throw Error();
      const touched = unique(
        bases.flatMap((b) =>
          git("diff", "--name-only", "--no-renames", "-z", b, a.oid, "--")
            .split("\0")
            .filter(Boolean),
        ),
      );
      a.changed = touched.slice(0, 3000);
      if (touched.length > a.changed.length)
        result.gaps.push("Changed path list limited to 3000 for " + a.ref);
    } catch {
      a.changed = [];
      result.gaps.push("No usable merge base for " + a.ref);
    }
    for (const b of inputs)
      if (a.oid !== b.oid && ancestor(git, a.oid, b.oid))
        prerequisites.push([a.ref, b.ref]);
  }
  result.prerequisites = prerequisites;

  function step(prior, input) {
    const id = key([prior, input.oid]);
    if (cache.has(id)) return cache.get(id);
    const row = {
      id: result.steps.length + 1,
      source: input.oid,
      target: prior,
    };
    cache.set(id, row);
    result.steps.push(row);
    try {
      const report = inspect(
        session,
        input.oid,
        prior,
        { impact: true, evidence: true, policy: options.policy },
        { policyRef: base },
      );
      const views = report.baseReports ?? [report];
      for (const view of views)
        for (const e of view.edges) {
          const pair = key([e.from, e.to]);
          if (links.size < 10000) links.set(pair, e);
          else if (
            !links.has(pair) &&
            !result.gaps.includes("Shared dependency limit reached.")
          )
            result.gaps.push("Shared dependency limit reached.");
        }
      const signals = report.decision.signals;
      Object.assign(row, {
        verdict: report.verdict,
        tree: report.tree,
        conflicts: report.conflicts,
        gaps: report.gaps,
        coverage: report.decision.coverage,
        findings: signals.slice(0, 100).map((s) => {
          const f = report.findings[s.indices[0]];
          return {
            fingerprint: s.fingerprint,
            evidence: s.evidence,
            rule: f.rule,
            file: f.file,
            line: f.line,
            message: f.message,
            attribution: s.attribution,
            severity: s.severity,
            suppressed: s.suppressed,
          };
        }),
        active: signals.filter((s) => !s.suppressed).length,
        omittedFindings: Math.max(0, signals.length - 100),
      });
      if (report.tree) {
        if (report.base === prior) row.commit = input.oid;
        else if (report.base === input.oid) row.commit = prior;
        else row.commit = commit(report.tree, prior, input.oid);
      }
    } catch {
      row.verdict = "INCOMPLETE";
      row.gaps = [
        "Could not inspect these revisions. Check history, policy and object availability.",
      ];
    }
    return row;
  }
  const subsets = groups(inputs);
  const selected =
    mode === "stack"
      ? [inputs]
      : subsets.filter(
          (s) =>
            s.length <= limits.maxSize &&
            (s.length > 1 || mode === "worktrees"),
        );
  result.excluded =
    mode === "stack"
      ? []
      : subsets.filter((s) => s.length > limits.maxSize).map(names);
  const queues = selected.map((items) => {
    const pending = [...permutations(items)];
    // Try an ancestry-respecting alternative early, even with a small budget.
    if (items.length > 1) {
      const reverse = items.slice().reverse();
      const depth = (x) =>
        prerequisites.filter(
          ([a, b]) => b === x.ref && items.some((i) => i.ref === a),
        ).length;
      const alternate = reverse.sort((a, b) => depth(a) - depth(b));
      const i = pending.findIndex((order) =>
        order.every((item, j) => item === alternate[j]),
      );
      if (i > 1) pending.splice(1, 0, ...pending.splice(i, 1));
    }
    return { refs: names(items), pending, orders: [] };
  });
  let budget = limits.limit;
  // Visit all selected sets before spending remaining slots on alternate orders.
  while (budget > 0) {
    let progressed = false;
    for (const q of queues) {
      if (!budget || !q.pending.length) continue;
      const order = q.pending.shift(),
        refs = names(order);
      const inversions = prerequisites.filter(
        ([a, b]) =>
          refs.includes(a) &&
          refs.includes(b) &&
          refs.indexOf(a) > refs.indexOf(b),
      );
      const steps = [];
      let prior = base;
      for (const input of order) {
        const row = step(prior, input);
        steps.push(row);
        prior = row.commit;
        if (!prior) break;
      }
      const verdict = worst([
        ...steps.map((x) => x.verdict),
        ...(inversions.length
          ? [options.policy?.blockOnReview ? "BLOCK" : "REVIEW"]
          : []),
      ]);
      q.orders.push({
        refs,
        steps: steps.map((s) => s.id),
        verdict,
        tree: prior ? steps.at(-1).tree : null,
        unattempted: refs.slice(steps.length),
        inversions,
        active: steps.reduce((n, s) => n + (s.active ?? 0), 0),
      });
      budget--;
      progressed = true;
    }
    if (!progressed) break;
  }
  result.combinations = queues.map(({ refs, pending, orders }) => {
    const untested = pending.map(names);
    const ranked = orders
      .filter(
        (o) =>
          o.tree &&
          !o.inversions.length &&
          ["PASS", "REVIEW"].includes(o.verdict),
      )
      .sort(
        (a, b) =>
          severity.indexOf(a.verdict) - severity.indexOf(b.verdict) ||
          a.active - b.active,
      );
    const differentTrees =
      new Set(orders.map((o) => o.tree).filter(Boolean)).size > 1;
    return {
      refs,
      orders,
      untested,
      recommended: differentTrees ? null : (ranked[0]?.refs ?? null),
      differentTrees,
    };
  });
  result.interactions = interactions(inputs, [...links.values()]);
  result.testedOrders = limits.limit - budget;
  result.untestedOrders = result.combinations.reduce(
    (n, c) => n + c.untested.length,
    0,
  );
  result.skippedSteps = result.combinations
    .flatMap((c) => c.orders)
    .reduce((n, o) => n + o.unattempted.length, 0);
}

export function plan(mode, refs, options = {}, inspect) {
  const {
    cwd = process.cwd(),
    target = "HEAD",
    includeUntracked = false,
  } = options;
  if (
    !Array.isArray(refs) ||
    refs.length > maxHeads ||
    new Set(refs).size !== refs.length ||
    (mode === "matrix" && refs.length < 2) ||
    (mode === "stack" && !refs.length)
  )
    throw Error("Expected distinct revisions (matrix 2–6, stack 1–6)");
  if (
    typeof includeUntracked !== "boolean" ||
    (includeUntracked && mode !== "worktrees")
  )
    throw Error("Untracked files require worktrees or watch");
  if (mode === "stack" && options.maxSize !== undefined)
    throw Error("Stack always checks the full input list");
  if (options.policy !== undefined) validatePolicy(options.policy);
  const limits = {
    maxHeads,
    maxSize:
      mode === "stack"
        ? refs.length
        : integer(options.maxSize ?? 2, 2, maxHeads, "max-size"),
    limit: integer(options.limit ?? 32, 1, 128, "limit"),
  };
  return withRepository(cwd, (session) => {
    const { git } = session;
    const base = resolve(session, target);
    const result = {
      version: "0.4.0-alpha.5",
      mode,
      target: { ref: target, oid: base },
      inputs: [],
      limits,
      steps: [],
      gaps: [],
    };
    if (mode === "worktrees") {
      limits.snapshot = snapshotLimits;
      const { entries, omitted } = inventory(session, includeUntracked);
      result.worktrees = entries;
      result.omittedWorktrees = omitted;
      if (omitted)
        result.gaps.push(omitted + " registered worktrees were not scanned.");
      for (const entry of entries) {
        const ref = entry.branch ?? entry.path;
        result.gaps.push(...entry.gaps.map((g) => ref + " · " + g));
        if (!entry.snapshot || ancestor(git, entry.snapshot, base)) continue;
        if (result.inputs.length === maxHeads) {
          result.gaps.push("Uncompared worktree " + ref);
          continue;
        }
        result.inputs.push({ ref, oid: entry.snapshot });
      }
    } else {
      result.inputs = refs.map((ref) => ({ ref, oid: resolve(session, ref) }));
      if (new Set(result.inputs.map((x) => x.oid)).size !== refs.length)
        throw Error("Two inputs resolve to the same commit");
    }
    simulate(session, inspect, result, options);
    if (mode === "worktrees") {
      const again = inventory(session, includeUntracked);
      if (
        key(again.entries) !== key(result.worktrees) ||
        again.omitted !== result.omittedWorktrees
      )
        result.gaps.push(
          "Worktrees changed during inspection. Repeat the scan.",
        );
    }
    for (const input of [
      result.target,
      ...(mode === "worktrees" ? [] : result.inputs),
    ]) {
      try {
        if (resolve(session, input.ref) === input.oid) continue;
      } catch {}
      result.gaps.push("Revision moved during inspection: " + input.ref);
    }
    if (result.gaps.length)
      for (const c of result.combinations) c.recommended = null;
    const verdicts = result.combinations.flatMap((c) =>
      c.orders.map((o) => o.verdict),
    );
    if (mode === "stack") result.requested = result.combinations[0].orders[0];
    result.verdict = worst([
      ...(result.requested ? [result.requested.verdict] : verdicts),
      ...(result.combinations.some((c) => c.differentTrees)
        ? [options.policy?.blockOnReview ? "BLOCK" : "REVIEW"]
        : []),
      ...(result.gaps.length || result.untestedOrders ? ["INCOMPLETE"] : []),
    ]);
    if (!verdicts.length && !result.gaps.length) result.verdict = "REVIEW";
    return result;
  });
}

export async function* monitor(
  { interval = 2000, count, signal, ...options } = {},
  scan,
) {
  integer(interval, 100, 3600000, "interval");
  if (count !== undefined) integer(count, 1, 100000, "count");
  let previous;
  for (
    let cycle = 1;
    !signal?.aborted && (count === undefined || cycle <= count);
    cycle++
  ) {
    const report = scan(options);
    const fingerprint = key([report.target, report.worktrees, report.gaps]);
    yield {
      ...report,
      mode: "watch",
      cycle,
      changed: previous !== fingerprint,
    };
    previous = fingerprint;
    if (cycle === count || signal?.aborted) return;
    try {
      await delay(interval, undefined, { signal });
    } catch (e) {
      if (e.name === "AbortError") return;
      throw e;
    }
  }
}

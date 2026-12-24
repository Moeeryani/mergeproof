// Display limits belong in renderers. Keep one entry per distinct diagnostic
// across the index, analysis and historical views of each comparison.
const seen = new WeakMap();
export function gap(report, message) {
  let messages = seen.get(report.gaps);
  if (!messages) seen.set(report.gaps, (messages = new Set(report.gaps)));
  if (messages.has(message)) return;
  messages.add(message);
  report.gaps.push(message);
}

// Count paths, not the number of times a shared Git blob was parsed.
// Require a model in every comparison snapshot where the path exists.
export function moduleCoverage(r, eligible, changed, connected, parsed) {
  const universe = new Set(eligible);
  const group = (paths) => {
    const files = [...new Set(paths)].filter((f) => universe.has(f));
    const missed = files.filter((f) => !parsed(f));
    const total = files.length,
      covered = total - missed.length;
    return {
      covered,
      total,
      percent: total ? Math.floor((10000 * covered) / total) / 100 : null,
      missed,
    };
  };
  return {
    changed: group(changed),
    dependencies: group(connected),
    affected: group(r.impact?.affected ?? r.semantic.impacted),
    repository: group(universe),
  };
}

export function coverageLines(report) {
  return (report.baseReports ?? [report]).flatMap((view) => {
    const c = view.semantic?.moduleCoverage;
    if (!c) return [];
    const prefix = report.baseReports ? view.base.slice(0, 10) + " " : "";
    return [
      prefix +
        "Parsed modules · " +
        Object.entries(c)
          .map(
            ([name, g]) =>
              name +
              " " +
              g.covered +
              "/" +
              g.total +
              (g.total ? " (" + g.percent + "%)" : " (n/a)"),
          )
          .join(" · "),
      ...(view.impact?.insufficient
        ? [prefix + "No applicable impact comparison for the changed scope."] : []),
      ...manualSummary(view, prefix),
      ...(view.semantic?.rules ?? [])
        .filter((r) => r.guardCases)
        .map(
          (r) =>
            prefix +
            "Guard tested on " +
            r.guardCases.candidate +
            " cases per revision · static state unknown · " +
            r.file +
            ":" +
            r.line,
        ),
      ...(view.impact?.postgresReplay?.candidate
        ? [
            prefix +
              "In-memory PostgreSQL replay · " +
              view.impact.postgresReplay.candidate.migrations +
              " migrations · " +
              view.impact.postgresReplay.candidate.variants.length +
              " variants · runtime permissions unverified",
          ]
        : []),
    ];
  });
}

function manualSummary(view, prefix) {
  const groups = new Map();
  const changed = new Set(view.changes);
  for (const row of view.impact?.manualReview ?? []) {
    const type =
      {
        "test-emitter": "Test event sources excluded from runtime matching",
        commonjs: "CommonJS imports",
        "row-security": "Row security",
        constraint: "SQL constraints",
        "column-policy": "Column policies",
        trigger: "Trigger controls",
        "function-call": "SQL calls",
        privilege: "SQL permissions",
        "sql-write": "SQL write behavior",
        procedure: "SQL procedures",
        "ts-assignment": "TypeScript assignments",
        "ts-inheritance": "Inherited TypeScript fields",
      }[row.kind] ?? "Other SQL operations";
    const group = groups.get(type) ?? { total: 0, changed: 0 };
    group.total++;
    if (changed.has(row.file)) group.changed++;
    groups.set(type, group);
  }
  return [...groups].map(
    ([label, group]) =>
      prefix +
      label +
      " not verified · " +
      group.changed +
      " changed operations of " +
      group.total +
      " total · see impact.manualReview",
  );
}

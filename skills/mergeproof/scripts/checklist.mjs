// Checklist observations are scoped evidence, never a manual sign-off.
function messages(text) {
  if (typeof text !== "string" || text.length > 1500000) return;
  const result = new Map();
  function visit(obj, parts) {
    if (parts.length > 30 || result.size > 20000) throw Error("limit");
    if (typeof obj === "string") {
      const args = [
        ...new Set(
          [...obj.matchAll(/\{\s*([A-Za-z_]\w*)\s*(?:,|\})/g)].map((m) => m[1]),
        ),
      ].sort();
      result.set(JSON.stringify(parts), JSON.stringify(args));
    } else if (obj && typeof obj === "object") {
      for (const [key, val] of Object.entries(obj)) visit(val, [...parts, key]);
    } else throw Error("invalid");
  }
  try {
    visit(JSON.parse(text), []);
    if (result.size) return result;
  } catch {}
}
function localeChecks(store, ref, changed, note) {
  const dirs = new Set(
    changed
      .map(
        (f) =>
          f.match(
            /^((?:.*\/)?(?:locales|messages|i18n)\/)[a-z]{2,3}(?:[-_][\w-]+)?\.json$/i,
          )?.[1],
      )
      .filter(Boolean),
  );
  if (!dirs.size) return;
  const groups = new Map();
  for (const f of store.files(ref)) {
    const dir = f.slice(0, f.lastIndexOf("/") + 1);
    if (
      !dirs.has(dir) ||
      !/^[a-z]{2,3}(?:[-_][\w-]+)?\.json$/i.test(f.slice(dir.length))
    )
      continue;
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(f);
  }
  let budget = 32;
  for (const dir of dirs) {
    const files = (groups.get(dir) ?? []).sort();
    if (files.length < 2 || files.length > budget) {
      note("32", "Locale comparison unavailable in " + dir);
      continue;
    }
    budget -= files.length;
    const maps = files.map((f) => messages(store.read.optional(ref, f)));
    if (maps.some((m) => !m)) {
      note("32", "Locale comparison unavailable in " + dir);
      continue;
    }
    for (let i = 1; i < maps.length; i++) {
      let missing = 0,
        wrong = 0;
      for (const k of new Set([...maps[0].keys(), ...maps[i].keys()])) {
        if (!maps[0].has(k) || !maps[i].has(k)) missing++;
        else if (maps[0].get(k) !== maps[i].get(k)) wrong++;
      }
      note(
        "32",
        files[0] +
          " vs " +
          files[i] +
          " · " +
          missing +
          " missing keys · " +
          wrong +
          " placeholder differences (simple names only)",
      );
    }
  }
}
export function checklistFacts(r, store) {
  const notes = new Map();
  function note(id, text) {
    if (!notes.has(id)) notes.set(id, []);
    const rows = notes.get(id);
    if (rows.length < 10) rows.push(text.slice(0, 420));
    else if (rows.length === 10) rows.push("More observations omitted");
  }
  const changed = new Set(r.changes),
    files = store.files(r.tree);
  const removed = r.changes.filter((f) => !files.has(f));
  note(
    "01",
    "Target is merge base: " + (r.target === r.base) + " · candidate " + r.tree,
  );
  note(
    "02",
    r.conflicts.length +
      " Git conflicts · " +
      (Array.isArray(r.resolutionDelta)
        ? r.resolutionDelta.length + " differences from automatic merge"
        : "no recorded comparison"),
  );
  note("03", r.overlap.length + " files changed on both sides");
  note("04", removed.length + " deleted paths (renames included)");
  const areas = [
    ["13", /(?:\/|^)(?:page|route)\.[jt]sx?$/],
    ["19", /(?:\/|^)(?:e2e|playwright)\/.*\.spec\./],
    ["26", /(?:^|\/)(?:worker|queue|jobs?)[._/-]/i],
    [
      "29",
      /(?:^|\/)(?:package(?:-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|pyproject\.toml|uv\.lock|requirements[^/]*\.txt|go\.(?:mod|sum)|Cargo\.(?:toml|lock)|poetry\.lock)$/,
    ],
    ["31", /\.(?:tsx|jsx|css|vue|svelte)$/],
    ["33", /(?:^|\/)prompts?\//],
    ["38", /(?:^|\/)(?:deploy\/|Dockerfile|compose\.|release\.md)/],
    ["40", /(?:^|\/)(?:test_[^/]+\.py|[^/]+\.(?:spec|test)\.[jt]sx?)$/],
  ];
  for (const [id, re] of areas) {
    const hits = r.changes.filter((f) => re.test(f));
    if (hits.length || id === "29")
      note(
        id,
        hits.length +
          " matching paths changed" +
          (id === "40" ? " (not executed)" : "") +
          " · " +
          hits.slice(0, 4).join(", "),
      );
  }
  const migrations = new Map();
  for (const f of files) {
    const match = /^((?:.*\/)?migrations\/\d+)[_-].*\.sql$/i.exec(f);
    if (!match) continue;
    const other = migrations.get(match[1]);
    if (other && (changed.has(f) || changed.has(other)))
      note("15", "Check duplicate migration number · " + other + " · " + f);
    if (!other || changed.has(f)) migrations.set(match[1], f);
  }
  localeChecks(store, r.tree, r.changes, note);
  const impact = r.impact;
  if (impact) {
    for (const [id, kinds] of [
      ["06", ["function"]],
      ["07", ["interface"]],
      ["11", ["rest", "openapi", "openapi-input"]],
      ["14", ["sql", "prisma"]],
      ["27", ["env"]],
    ]) {
      const rows = impact.checks.filter(
        (x) =>
          kinds.includes(x.kind) &&
          (changed.has(x.file) || changed.has(x.producer)),
      );
      if (rows.length)
        note(
          id,
          rows.length +
            " related comparisons · " +
            rows.filter((x) => x.states.candidate === "fail").length +
            " failing · " +
            rows.filter((x) => x.states.candidate === "unknown").length +
            " unknown",
        );
    }
    for (const [id, kind] of [
      ["17", "sql-write"],
      ["21", "row-security"],
      ["35", "privilege"],
    ]) {
      const sites = impact.manualReview.filter(
        (x) => x.kind === kind && changed.has(x.file),
      );
      if (sites.length)
        note(
          id,
          sites.length +
            " changed-file " +
            kind +
            " sites · inspect impact.manualReview",
        );
    }
    const replay = impact.postgresReplay?.candidate;
    if (replay)
      note(
        "15",
        replay.migrations +
          " migrations replayed in memory across " +
          replay.variants.length +
          " scenarios",
      );
  }
  return notes;
}

// Caller-supplied, trusted harness only. No shell, test discovery or execution
// of files from an audited branch. Failure cannot return a partial receipt.
export async function exerciseChecklist(report, plans) {
  const checks = structuredClone(report.checks);
  if (checks.some((c) => c.scenarios?.some((s) => s.tree !== report.tree)))
    throw Error("Checklist revision mismatch");
  for (const { tree, id, label, run } of plans) {
    if (!report.tree || tree !== report.tree)
      throw Error("Checklist revision mismatch");
    const check = checks.find((c) => c.id === id);
    if (
      !check ||
      typeof label !== "string" ||
      !label.trim() ||
      label.length > 140 ||
      check.scenarios?.some((x) => x.label === label)
    )
      throw Error("Invalid checklist scenario");
    const result = await run(tree);
    const { passed, failed, skipped, cancelled = 0, todo = 0, total = passed } = result;
    if (report.tree !== tree || (result.tree !== undefined && result.tree !== tree))
      throw Error("Checklist revision mismatch");
    if (failed) throw Error("Checklist scenario failed");
    if (
      !Number.isSafeInteger(passed) ||
      passed < 1 ||
      skipped !== 0 ||
      cancelled !== 0 ||
      todo !== 0 ||
      total !== passed ||
      failed !== 0
    )
      throw Error("Checklist scenario incomplete");
    (check.scenarios ??= []).push({ label, passed, tree });
  }
  return { ...report, checks };
}

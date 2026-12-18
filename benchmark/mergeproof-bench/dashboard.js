"use strict";
const $ = (id) => document.getElementById(id);
const data = JSON.parse($("data").textContent);
const t = data.totals;
const num = (value) => Number(value).toLocaleString("en-US");
function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function table(container, headers, rows) {
  const tab = node("table");
  const head = tab.createTHead().insertRow(),
    body = tab.createTBody();
  for (const h of headers) head.append(node("th", h));
  for (const row of rows) {
    const tr = body.insertRow();
    for (const x of row) {
      const td = tr.insertCell();
      td.append(x instanceof Node ? x : document.createTextNode(String(x)));
      if (x instanceof Node && x.className === "alert") td.className = "warn";
    }
  }
  $(container).replaceChildren(
    rows.length ? tab : node("p", "No matches. Adjust your filters."),
  );
}
function tabs(id, labels, select) {
  const buttons = [];
  for (const [key, label] of Object.entries(labels)) {
    const btn = node("button", label);
    btn.onclick = () => {
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      select(key);
    };
    buttons.push(btn);
    $(id).append(btn);
  }
  buttons[0].click();
}
for (const [value, label, detail] of [
  [t.merges, "Recorded merges", num(t.projects) + " public projects"],
  [
    t.files,
    "Changed files scanned",
    num(t.skipped) + " skipped by limits or format",
  ],
  [
    t.repairs,
    "Mirror mismatches repaired",
    num(t.uniqueFixes) + " distinct upstream fixes",
  ],
  [
    data.scores.find((s) => s.cohort === "catalog").tp +
      data.scores.find((s) => s.cohort === "catalog").tn,
    "Catalog predictions correct",
    "6,000 hypothetical pairs",
  ],
]) {
  const card = node("article");
  card.append(
    node("b", num(value)),
    node("strong", label),
    node("small", detail),
  );
  $("numbers").append(card);
}
function ratio(value) {
  if (!value) return "N/A";
  const pct = (x) => (x * 100).toFixed(2) + "%";
  const box = node("div");
  box.append(
    node("b", pct(value.rate)),
    node("small", num(value.hits) + " / " + num(value.total)),
    node("small", pct(value.low) + " – " + pct(value.high)),
  );
  return box;
}
const labels = {
  holdout: "Holdout",
  history: "All history",
  development: "Development",
  prior: "Prior projects",
  "full audit": "Full audits",
  "after repair": "After repair",
  catalog: "Catalog",
  mutations: "Mutations",
};
const scope = {
  "full audit":
    "Deep audits of every labeled drift and one control per project. The result concerns the selected field only.",
  "after repair":
    "Repeat the exact field check on the later commit against the same baseline. These are all negative cases.",
  catalog:
    "Two historical version records compete for one active package name. SQLite independently checks the hypothetical catalog rule.",
  mutations:
    "Both edit directions at five boundaries. Unrelated charge and page-size fields challenge the inference rules.",
};
let cohort;
function metrics() {
  const rows = data.scores.filter(
    (r) =>
      r.cohort === cohort && (!$("tier").value || r.tier === $("tier").value),
  );
  $("context").textContent =
    scope[cohort] ||
    "Marker and contract rows count recorded merges. Mirror rows count first-parent field transitions. Inputs without a label stay unscored.";
  table(
    "metrics",
    [
      "Rule",
      "Level",
      "TP",
      "FP",
      "FN",
      "TN",
      "Precision",
      "Recall",
      "False blocks",
      "Partial",
      "Unscored",
    ],
    rows.map((r) => [
      r.rule,
      r.tier,
      num(r.tp),
      r.fp ? node("strong", r.fp, "alert") : 0,
      r.fn ? node("strong", r.fn, "alert") : 0,
      num(r.tn),
      ratio(r.precision),
      ratio(r.recall),
      ratio(r.falseBlocks),
      num(r.incomplete),
      num(r.unscored),
    ]),
  );
  $("limits").textContent =
    cohort === "mutations"
      ? "Four unrelated-field examples produced false warnings. Four dynamic failures were missed in ten unsupported trials. These misses are disclosed separately from supported recall."
      : cohort === "catalog"
        ? "The inputs come from real Git revisions. The catalog and uniqueness requirement are hypothetical."
        : scope[cohort]
          ? "A partial audit can detect a specific mismatch. The counts describe only that field. Other findings require separate review."
          : "Small positive counts leave considerable uncertainty. Partial rows describe limited file coverage and may overlap the scored or unscored columns.";
}
$("tier").onchange = metrics;
tabs("groups", labels, (key) => {
  cohort = key;
  $("tier").value = "";
  metrics();
});
function link(project, sha) {
  if (!sha) return "Unconfirmed";
  const a = node("a", sha.slice(0, 9));
  a.href =
    "https://github.com/" +
    project.split("/").map(encodeURIComponent).join("/") +
    "/commit/" +
    encodeURIComponent(sha);
  a.rel = "noopener noreferrer";
  a.target = "_blank";
  return a;
}
const views = {
  mirrors: {
    label: "Mirror repairs",
    rows: data.repairRows,
    head: ["Project", "Split", "Field", "Mismatch", "Repair", "Signal cleared"],
    cells: (r) => [
      r.project,
      r.split,
      r.field,
      link(r.project, r.id),
      link(r.project, r.fix),
      r.observed && !r.after ? "Yes" : "No",
    ],
  },
  markers: {
    label: "Markers",
    rows: data.markers,
    head: ["Project", "File", "Line", "Merge", "Repair", "Git conflict"],
    cells: (r) => [
      r.project,
      r.path,
      r.line,
      link(r.project, r.sha),
      link(r.project, r.repair),
      r.conflict ? "Yes" : "No",
    ],
  },
  projects: {
    label: "Projects",
    rows: data.projects,
    head: [
      "Project",
      "Split",
      "Tip",
      "Merges",
      "Markers",
      "Contracts",
      "Mirrors",
    ],
    cells: (r) => [
      r.project,
      r.split,
      link(r.project, r.tip),
      r.merges,
      ...["committed-conflict", "package-contract", "inferred-equal"].map(
        (k) => {
          const d = r.detectors[k];
          return d && d.tp + d.tn + d.fp + d.fn
            ? [d.tp, d.fp, d.fn, d.tn].join(" / ")
            : "—";
        },
      ),
    ],
  },
  differences: {
    label: "Mutation discrepancies",
    rows: data.disagreements,
    head: ["Family", "Delta", "Incoming", "Expected", "Observed", "Treatment"],
    cells: (r) => [
      r.family,
      r.delta,
      r.reverse ? "Charge" : "Limit",
      r.expected ? "Violation" : "Safe",
      r.observed ? "Warning" : "No warning",
      r.supported ? "False positive" : "Unsupported miss",
    ],
  },
};
let view,
  start = 0;
function records() {
  const query = $("search").value.trim().toLowerCase();
  const rows = view.rows.filter(
    (r) =>
      !query ||
      Object.values(r).some(
        (v) => typeof v === "string" && v.toLowerCase().includes(query),
      ),
  );
  table("records", view.head, rows.slice(start, start + 8).map(view.cells));
  $("count").textContent =
    (rows.length ? start + 1 : 0) +
    "–" +
    Math.min(start + 8, rows.length) +
    " of " +
    rows.length +
    (view === views.projects ? " · TP / FP / FN / TN" : "");
  $("prev").disabled = start === 0;
  $("next").disabled = start + 8 >= rows.length;
}
$("search").oninput = () => {
  start = 0;
  records();
};
$("prev").onclick = () => {
  start -= 8;
  records();
};
$("next").onclick = () => {
  start += 8;
  records();
};
tabs(
  "views",
  Object.fromEntries(Object.entries(views).map(([k, v]) => [k, v.label])),
  (k) => {
    view = views[k];
    start = 0;
    $("search").value = "";
    records();
  },
);
const c = t.auditCosts;
for (const [title, desc] of [
  [
    "Deep audits",
    num(c.ms.n) +
      " unique comparisons · median " +
      c.ms.p50 +
      " ms · p95 " +
      c.ms.p95 +
      " ms · peak worker RSS " +
      Math.ceil(c.peakKiB.max / 1024) +
      " MiB. " +
      c.incomplete +
      " incomplete scopes.",
  ],
  [
    "Shared tasks",
    data.comparisonSummary
      .map((x) => x.tool + " matched " + x.matches + " of " + x.ms.n)
      .join(" · ") +
      ". The OpenAPI pair ran six times per tool. Git checked marker changes.",
  ],
]) {
  const col = node("div");
  col.append(node("h3", title), node("p", desc));
  $("costs").append(col);
}

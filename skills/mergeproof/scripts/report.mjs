import { createHash } from "node:crypto";
const script = `const search=document.querySelector('#filter')
const rows=[...document.querySelectorAll('section tbody tr')]
search.addEventListener('input',()=>{
 const query=search.value.toLowerCase().trim()
 let visible=0
 for(const row of rows){
 row.hidden=!row.textContent.toLowerCase().includes(query)
 if(!row.hidden)visible++
 }
 document.querySelector('output').textContent=visible+' of '+rows.length+' rows'
})
const graph=document.getElementById('focus')
if(graph){
 const up=new Map(),down=new Map()
 function add(m,k,v){if(!m.has(k))m.set(k,new Set());m.get(k).add(v)}
 for(const row of document.querySelectorAll('#edges tbody tr')){
 const a=row.cells[0].textContent,b=row.cells[2].textContent
 add(up,a,b);add(down,b,a)
 }
 const options=new Set([...down.keys(),...up.keys()])
 for(const name of options)graph.add(new Option(name,name))
 function render(){
 for(const [m,id] of [[down,'down'],[up,'up']]){
 const box=document.getElementById(id)
 box.replaceChildren()
 const visited=new Set([graph.value])
 let frontier=[graph.value],depth=0
 while(frontier.length && visited.size<101){
 const next=[]
 for(const name of frontier){
 for(const other of m.get(name)||[]){
 if(visited.has(other)||visited.size>100)continue
 visited.add(other);next.push(other)
 }
 }
 if(next.length){
 const label=document.createElement('p')
 label.textContent=++depth===1?'Direct':'Distance '+depth
 box.append(label)
 for(const name of next){
 const button=document.createElement('button')
 button.textContent=name
 button.onclick=()=>{graph.value=name;render()}
 box.append(button)
 }
 }
 frontier=next
 }
 if(visited.size===1)box.textContent='None observed'
 if(visited.size>=101)box.append(' Display limited to 100 nodes.')
 }
 }
 graph.onchange=render
 render()
}`;
const hash = createHash("sha256").update(script).digest("base64");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
function scopeNotes(r) {
  const notes = [];
  if (r.mergeBases)
    notes.push(
      "Compared every best merge base · " + r.mergeBases.join(", "),
      "Per-base reports are available in JSON. Single-base fields show " +
        r.base,
    );
  for (const view of r.baseReports ?? [r]) {
    const info = view.semantic;
    const prefix = r.mergeBases ? view.base.slice(0, 10) + " · " : "";
    if (info?.nonModules?.length) {
      const counts = new Map();
      for (const item of info.nonModules)
        counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
      notes.push(
        prefix +
          "Outside module analysis · " +
          [...counts].map(([reason, n]) => reason + " (" + n + ")").join(", "),
      );
    }
    if (info?.legacyPrint?.length)
      notes.push(
        prefix +
          "Python 2 print recovery · " +
          info.legacyPrint.length +
          " versions · verify dialect manually",
      );
    if (info?.diagnostics?.length) {
      notes.push(
        prefix +
          info.diagnostics.length +
          " source versions with parser diagnostics · no contract inference",
      );
      for (const item of info.diagnostics.slice(0, 5))
        notes.push(
          prefix +
            item.file +
            ":" +
            item.errors[0].line +
            " · " +
            item.errors[0].code,
        );
    }
  }
  return notes;
}

function decisionNotes(r) {
  if (!r.decision) return [];
  const { coverage, signals, legacyVerdict, blockOnReview } = r.decision;
  return [
    "Evidence mode · " +
      r.mode +
      " · " +
      (coverage.complete ? "selected scope checked" : "incomplete scope") +
      " · legacy " +
      legacyVerdict +
      (blockOnReview ? " · block on review" : ""),
    ...coverage.views
      .filter((view) => view.unresolved || view.ruleLimit)
      .map(
        (view) =>
          view.base.slice(0, 10) +
          " · unresolved candidate rules: " +
          view.unresolved +
          (view.ruleLimit ? " · source rule display limit reached" : ""),
      ),
    ...signals.map((s) =>
      [
        s.suppressed ? "SUPPRESSED" : s.severity,
        s.rule,
        r.findings[s.indices[0]].file,
        s.evidence,
        s.attribution,
        s.indices.length + " observation(s)",
        s.fingerprint,
      ].join(" · "),
    ),
  ];
}

function reviewNote(r) {
  const checks = r.checks.filter((c) => c.status === "Unverified").length;
  const manual = checks + " unverified manual checks";
  if (r.verdict === "PASS")
    return "No active findings in selected checks · " + manual;
  if (r.verdict !== "REVIEW") return manual;
  if (scopeNotes(r).length && !r.findings.length)
    return "Review analysis scope · " + manual;
  return (
    (r.findings.length ? "Review flagged changes" : "No automated findings") +
    " · " +
    manual
  );
}

// Combine repeated human prompts without changing JSON, SARIF or annotations.
function reviewPrompts(findings) {
  const rows = [],
    groups = new Map();
  for (const item of findings) {
    if (
      item.level !== "review" ||
      item.line ||
      item.states ||
      item.observedAgainst ||
      !["manifest-removed", "migration-edit", "package-contract"].includes(
        item.rule,
      )
    ) {
      rows.push(item);
      continue;
    }
    const key = JSON.stringify([item.rule, item.message, item.origin]);
    if (!groups.has(key)) {
      const group = { ...item, paths: [] };
      groups.set(key, group);
      rows.push(group);
    }
    groups.get(key).paths.push(item.file);
  }
  return rows.map((item) =>
    item.paths?.length > 1
      ? {
          ...item,
          file: item.paths.length + " files · " + item.paths.join(", "),
        }
      : item,
  );
}

export function summary(r, contracts) {
  const findings = contracts
    ? r.findings.filter(
        (x) => x.states || /route|field|contract|schema/.test(x.rule),
      )
    : r.findings;
  return [
    "MergeProof  /  " + r.verdict,
    r.source.slice(0, 10) + " → " + r.target.slice(0, 10),
    r.changes.length +
      " candidate paths · " +
      r.overlap.length +
      " shared paths · " +
      r.conflicts.length +
      " Git conflicts · " +
      r.findings.length +
      " total findings",
    ...decisionNotes(r),
    ...scopeNotes(r),
    ...(r.demo
      ? [
          r.demo.scenario,
          r.demo.repair + " · repair verified by static analysis",
        ]
      : []),
    ...(r.semantic
      ? [
          "Source analysis · " +
            r.semantic.parsed +
            " parsed · " +
            r.semantic.skipped +
            " skipped · " +
            r.semantic.impacted.length +
            " downstream modules",
        ]
      : []),
    ...(r.discovery
      ? [
          "Discovery · " +
            r.discovery.suggestions.length +
            " suggestions · " +
            r.discovery.scanned +
            " documents · " +
            r.discovery.skipped +
            " skipped or truncated",
        ]
      : []),
    ...(r.importScan
      ? [
          "Dependency scan · " +
            r.importScan.loaded +
            " of " +
            r.importScan.relevant +
            " relevant scripts loaded · " +
            r.importScan.total +
            " scripts in tree",
        ]
      : []),
    ...(r.runtime
      ? [
          (r.runtime.runner ?? "node") +
            " test · " +
            r.runtime.classification +
            " · " +
            r.runtime.test +
            " · " +
            JSON.stringify(r.runtime.states),
        ]
      : []),
    ...(r.properties ?? [])
      .filter((p) => p.witness !== null)
      .map(
        (p) =>
          "Counterexample  " +
          p.id +
          "  " +
          p.witness +
          (p.op === "lte"
            ? " exceeds " + p.accepted[1]
            : " outside [" + p.accepted.join(", ") + "]"),
      ),
    ...r.conflicts.map((x) => "Conflict: " + x),
    ...reviewPrompts(findings).map(
      (x) =>
        x.level.toUpperCase() +
        "  " +
        x.rule +
        "  " +
        x.file +
        (x.line ? ":" + x.line : "") +
        "  " +
        x.message +
        (x.origin ? " [" + x.origin + "]" : ""),
    ),
    ...r.gaps.map((g) => "Gap: " + g),
    reviewNote(r),
  ].join("\n");
}
export function html(r) {
  const table = (head, rows) =>
    '<div class="scroll"><table><thead><tr>' +
    head.map((x) => "<th>" + esc(x) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" + row.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>";
  const section = (name, body) =>
    "<section><h2>" + name + "</h2>" + body + "</section>";
  const list = (arr) => arr.map((x) => "<p>" + esc(x) + "</p>").join("");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'"><title>MergeProof · ${esc(r.verdict)}</title>
<style>body{font:16px/1.5 system-ui;background:#0b1920;color:#eefafa;margin:0 auto;max-width:960px;padding:4vw}header,aside{display:flex;gap:15px;flex-wrap:wrap;align-items:center;justify-content:space-between}b{color:#62e6bd}strong{color:#ffbc86}h1{font-size:clamp(32px,6vw,66px);letter-spacing:-.05em;line-height:1.1}section,details{background:#122831;padding:20px;margin:15px 0;border-radius:12px}summary{cursor:pointer}h2{font-size:18px;margin:0 0 10px}p,td{overflow-wrap:anywhere}p{color:#bdd4d9}table{width:100%;border-collapse:collapse;font-size:14px;text-align:left}.scroll{overflow:auto;max-height:480px}th,td{padding:10px;border-bottom:1px solid #2a454d}th{color:#79e6c6}td:last-child{color:#ffcc9e}code{overflow-wrap:anywhere}a{color:#84efca}input{background:#122831;color:white;padding:12px;border:1px solid #5cae99;border-radius:6px;font:inherit;max-width:90%}output{color:#79e6c6;margin-left:12px}th{position:sticky;top:0;background:#122831}section{border:1px solid #25424c}label{display:block;margin:20px 0 6px}select,button{padding:9px;color:#bbf6e1;background:#0b1920;border:1px solid #37665d;border-radius:6px;cursor:pointer;max-width:100%;overflow-wrap:anywhere}button{margin:3px}button:hover{border-color:#62e6bd}.graph{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:12px;margin:20px 0}.graph article{min-width:0;background:#10242c;padding:12px;border-radius:8px}</style>
<header><b>⑂ &nbsp; MergeProof / 0.4.0-alpha.2</b><code>${esc(r.source.slice(0, 10))} → ${esc(r.target.slice(0, 10))}</code></header>
<h1>${esc(r.verdict)} <strong>·</strong> ${r.findings.length} findings</h1>
<p>${esc(reviewNote(r))}</p>
${list(decisionNotes(r))}
${list(scopeNotes(r))}
<aside>${r.changes.length} candidate paths &nbsp; / &nbsp; ${r.overlap.length} shared paths &nbsp; / &nbsp; ${r.conflicts.length} Git conflicts</aside>
${r.demo ? section("Checkout · verified repair", list([r.demo.scenario, r.demo.repair + " · the combined guard now passes static analysis."])) : ""}
<label for="filter">Filter evidence by file, rule or outcome</label>
<input type="search" id="filter" placeholder="Try checkout.ts"><output aria-live="polite"></output>
${
  r.semantic
    ? section(
        "Source analysis · advisory",
        list([
          r.semantic.parsed +
            " parsed versions · " +
            r.semantic.skipped +
            " skipped · " +
            r.semantic.impacted.length +
            " downstream modules",
          ...(r.semantic.rules.length >= 200
            ? ["Showing up to 200 rules."]
            : []),
        ]) +
          (r.semantic.rules.length
            ? table(
                ["Guard or assertion", "Base", "Target", "Source", "Candidate"],
                r.semantic.rules.map((x) => [
                  x.file +
                    ":" +
                    x.line +
                    " · " +
                    x.left +
                    " " +
                    x.op +
                    " " +
                    x.right,
                  ...Object.values(x.states),
                ]),
              )
            : ""),
      )
    : ""
}
${
  r.findings.some((x) => x.states)
    ? section(
        "Findings across revisions",
        table(
          [
            "Location",
            "Origin",
            "Base",
            "Target",
            "Source",
            "Candidate",
            "Suggested action",
          ],
          r.findings
            .filter((x) => x.states)
            .map((x) => [
              x.file,
              x.origin ?? x.rule,
              ...["base", "target", "source", "candidate"].map(
                (k) => x.states[k] ?? "—",
              ),
              x.remedy ?? x.message,
            ]),
        ),
      )
    : ""
}
${section(
  "Evidence",
  list([...r.conflicts, ...r.gaps]) +
    (r.findings.length
      ? table(
          ["Rule", "Location", "Evidence"],
          r.findings.map((x) => [
            x.rule,
            x.file + (x.line ? ":" + x.line : ""),
            x.message,
          ]),
        )
      : "<p>No rule findings. Manual review is still required.</p>"),
)}
${
  r.discovery
    ? section(
        "Inferred rules · advisory",
        list([
          r.discovery.scanned +
            " data documents · " +
            r.discovery.skipped +
            " skipped or truncated. Confirm intent before promoting rules.",
        ]) +
          table(
            [
              "Relationship",
              "Evidence",
              "Base",
              "Target",
              "Source",
              "Candidate",
            ],
            r.discovery.suggestions.map((x) => [
              x.left.file +
                "#" +
                x.left.pointer +
                " " +
                x.op +
                " " +
                x.right.file +
                "#" +
                x.right.pointer,
              x.reason + " · " + x.status,
              ...Object.values(x.states),
            ]),
          ),
      )
    : ""
}
${r.runtime ? section("Isolated test · " + esc(r.runtime.classification), table(["Test", "Base", "Target", "Source", "Candidate"], [[r.runtime.test, ...Object.values(r.runtime.states)]])) : ""}
${
  r.probes
    ? section(
        "Contract comparison",
        table(
          ["Rule", "Base", "Target", "Source", "Candidate"],
          r.probes.map((p) => [p.id, ...Object.values(p.states)]),
        ),
      )
    : ""
}
${
  r.properties?.length
    ? section(
        "Candidate integer properties",
        table(
          ["Rule", "Operator", "Offered", "Accepted", "Counterexample"],
          r.properties.map((p) => [
            p.id,
            p.op,
            p.op === "lte" ? p.offered[0] : p.offered.join(" … "),
            p.op === "lte" ? "≤ " + p.accepted[1] : p.accepted.join(" … "),
            p.witness ?? "None",
          ]),
        ),
      )
    : ""
}
${
  r.edges.length
    ? section(
        "Dependencies",
        '<label for="focus">Explore a module</label><select id="focus"></select><div class="graph"><article><b>Used by</b><div id="down"></div></article><article><b>Depends on</b><div id="up"></div></article></div><div id="edges">' +
          table(
            ["Consumer", "Depends on →", "Provider"],
            r.edges.map((e) => [e.from, e.kind, e.to]),
          ) +
          "</div>",
      )
    : ""
}
<details><summary>Revision evidence and changed paths</summary>${
    table(
      ["Revision", "Object"],
      ["base", "target", "source", "tree", "recorded"].map((k) => [
        k,
        r[k] ?? "—",
      ]),
    ) + list(r.changes)
  }</details>
<details><summary>${r.checks.length} manual checks</summary>${table(
    ["ID", "Area", "Review"],
    r.checks.map((c) => [c.id, c.title, c.action]),
  )}</details>
<p>Local simulation · No merge approval implied. Verify the combined behavior.</p><script type="module">${script}</script></html>`;
}

// The output is local. Escape fields before use in workflow command syntax.
export function annotations(r) {
  const encode = (s) =>
    String(s)
      .replaceAll("%", "%25")
      .replaceAll("\r", "%0D")
      .replaceAll("\n", "%0A")
      .replaceAll(":", "%3A")
      .replaceAll(",", "%2C");
  return [
    ...r.findings,
    ...r.conflicts.map((file) => ({
      file,
      level: "break",
      message: "Git merge conflict",
      rule: "git-conflict",
    })),
    ...scopeNotes(r).map((message) => ({ message, rule: "analysis-scope" })),
    ...r.gaps.map((message) => ({ message, rule: "incomplete" })),
  ]
    .map(
      (f) =>
        "::" +
        (f.level === "break" ? "error" : "warning") +
        " " +
        (f.file
          ? "file=" + encode(f.file) + ",line=" + (f.line ?? 1) + ","
          : "") +
        "title=" +
        encode(f.rule) +
        "::" +
        encode(f.message) +
        "\n",
    )
    .join("");
}

// Keep all repository-derived text in an indented Markdown code block.
// A newline in a filename must never create a new heading or mention.
export function draft(r) {
  const lines = summary(r)
    .split(/\r\n|\r|\n/)
    .map(
      (x) => "    " + x.replaceAll("@", "＠").replace(/[\x00-\x1f\x7f]/g, " "),
    );
  return [
    "## MergeProof · " + r.verdict,
    "",
    "Source `" + r.source + "` → target `" + r.target + "`",
    "",
    ...lines.slice(0, 50).map((line) => line.slice(0, 500)),
    "",
    ...(lines.length > 50 || lines.some((line) => line.length > 500)
      ? ["Output shortened. Inspect the full local report.", ""]
      : []),
    "Confirm the findings and outstanding checks before merging.",
    "",
  ].join("\n");
}

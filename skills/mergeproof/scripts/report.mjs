const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
          "Node test · " +
            r.runtime.test +
            " · " +
            JSON.stringify(r.runtime.states),
        ]
      : []),
    ...r.conflicts.map((x) => "Conflict: " + x),
    ...findings.map(
      (x) =>
        x.level.toUpperCase() +
        "  " +
        x.rule +
        "  " +
        x.file +
        (x.line ? ":" + x.line : "") +
        "  " +
        x.message,
    ),
    ...r.gaps.map((g) => "Gap: " + g),
    "Review the remaining 40 behavioral checks before deciding.",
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
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>MergeProof · ${esc(r.verdict)}</title>
<style>body{font:16px/1.5 system-ui;background:#0b1920;color:#eefafa;margin:0 auto;max-width:960px;padding:4vw}header,aside{display:flex;gap:15px;flex-wrap:wrap;align-items:center;justify-content:space-between}b{color:#62e6bd}strong{color:#ffbc86}h1{font-size:clamp(32px,6vw,66px);letter-spacing:-.05em;line-height:1.1}section,details{background:#122831;padding:20px;margin:15px 0;border-radius:12px}summary{cursor:pointer}h2{font-size:18px;margin:0 0 10px}p,td{overflow-wrap:anywhere}p{color:#bdd4d9}table{width:100%;border-collapse:collapse;font-size:14px;text-align:left}.scroll{overflow:auto;max-height:480px}th,td{padding:10px;border-bottom:1px solid #2a454d}th{color:#79e6c6}td:last-child{color:#ffcc9e}code{overflow-wrap:anywhere}a{color:#84efca}</style>
<header><b>⑂ &nbsp; MergeProof / 0.2</b><code>${esc(r.source.slice(0, 10))} → ${esc(r.target.slice(0, 10))}</code></header>
<h1>${esc(r.verdict)} <strong>·</strong> ${r.findings.length} findings</h1>
<aside>${r.changes.length} candidate paths &nbsp; / &nbsp; ${r.overlap.length} shared paths &nbsp; / &nbsp; ${r.conflicts.length} Git conflicts</aside>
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
${r.runtime ? section("Isolated Node test", table(["Test", "Target", "Source", "Candidate"], [[r.runtime.test, ...Object.values(r.runtime.states)]])) : ""}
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
  r.edges.length
    ? section(
        "Dependencies",
        table(
          ["From", "Relationship", "To"],
          r.edges.map((e) => [e.from, e.kind, e.to]),
        ),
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
<details><summary>40 outstanding manual checks</summary>${table(
    ["ID", "Area", "Review"],
    r.checks.map((c) => [c.id, c.title, c.action]),
  )}</details>
<p>Local simulation · No merge approval implied. Verify the combined behavior.</p></html>`;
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

const { execFile } = require("node:child_process");
const { existsSync, realpathSync } = require("node:fs");
const { win32, resolve, relative, isAbsolute, sep } = require("node:path");

// Windows npm shims are batch files. Resolve the global install without a shell.
function launcher(
  platform = process.platform,
  path = process.env.PATH,
  exists = existsSync,
) {
  if (platform === "win32") {
    const dirs = (path ?? "")
      .split(";")
      .map((dir) => dir.replace(/^"|"$/g, ""))
      .filter((dir) => win32.isAbsolute(dir));
    const lookup = (...parts) =>
      dirs.map((dir) => win32.join(dir, ...parts)).find(exists);
    const node = lookup("node.exe");
    const cli = lookup(
      "node_modules",
      "@moeeryani",
      "mergeproof",
      "skills",
      "mergeproof",
      "scripts",
      "cli.mjs",
    );
    if (node && cli) return [node, cli];
  }
  return ["mergeproof"];
}
exports.launcher = launcher;
// Diagnostics correspond to committed source lines. A target edit may have
// shifted them in the simulation. Never follow a path outside the workspace.
function display(vscode, diagnostics, cwd, report) {
  const lines = [
    "MergeProof / " + report.verdict,
    report.source + " → " + report.target,
    report.overview.coverageComplete
      ? "Selected scope checked"
      : "Incomplete coverage",
    ...report.conflicts.map((x) => "Conflict · " + x),
    ...report.gaps.map((x) => "Gap · " + x),
  ];
  const files = new Map();
  const root = realpathSync(cwd);
  const changed = new Set(report.targetChanges);
  for (const signal of report.decision.signals) {
    if (signal.suppressed) continue;
    const f = report.findings[signal.indices[0]];
    const message = [
      signal.evidence,
      signal.attribution,
      f.rule,
      f.message,
      f.remedy,
    ]
      .filter(Boolean)
      .join(" · ")
      .replace(/[\p{Cc}\p{Bidi_Control}]/gu, " ");
    lines.push(f.file + " · " + message);
    if (
      !report.tree ||
      report.dirty ||
      report.mergeBases ||
      changed.has(f.file) ||
      !f.file ||
      /[\\:\p{Cc}]/u.test(f.file) ||
      isAbsolute(f.file) ||
      f.file.split("/").some((x) => !x || x === ".." || x === ".")
    )
      continue;
    const path = resolve(root, f.file);
    try {
      if (
        realpathSync(path) !== path ||
        relative(root, path).startsWith(".." + sep)
      )
        continue;
    } catch {
      continue;
    }
    if (
      vscode.workspace.textDocuments?.some(
        (doc) => doc.isDirty && doc.uri.fsPath === path,
      )
    )
      continue;
    const line = Number.isSafeInteger(f.line) && f.line > 0 ? f.line - 1 : 0;
    const diagnostic = new vscode.Diagnostic(
      new vscode.Range(line, 0, line, 1),
      message,
      signal.severity === "error"
        ? vscode.DiagnosticSeverity.Error
        : vscode.DiagnosticSeverity.Warning,
    );
    diagnostic.source = "MergeProof";
    diagnostic.code = f.rule;
    if (!files.has(path)) files.set(path, []);
    files.get(path).push(diagnostic);
  }
  for (const [path, list] of files)
    diagnostics.set(vscode.Uri.file(path), list);
  return lines
    .map((x) => x.replace(/[\p{Cc}\p{Bidi_Control}]/gu, " "))
    .join("\n");
}

function review(
  vscode,
  channel,
  run = execFile,
  resolveCommand = launcher,
  diagnostics = null,
  isCurrent = () => true,
) {
  const folders = vscode.workspace.workspaceFolders;
  if (
    !vscode.workspace.isTrusted ||
    folders?.length !== 1 ||
    folders[0].uri.scheme !== "file"
  )
    return vscode.window.showWarningMessage(
      "Open one trusted local Git project.",
    );
  diagnostics?.clear();
  const [bin, ...args] = resolveCommand();
  channel.show(true);
  channel.replace("Inspecting committed revisions…\n");
  return new Promise((resolve) =>
    run(
      bin,
      [
        ...args,
        "audit",
        "HEAD",
        ...(diagnostics ? ["--impact", "--evidence", "--json"] : ["--deep"]),
      ],
      {
        cwd: folders[0].uri.fsPath,
        timeout: 120000,
        maxBuffer: 8e6,
        shell: false,
      },
      (err, out, stderr) => {
        if (!isCurrent()) {
          resolve({ status: 3, text: "Review superseded." });
          return;
        }
        let text = out || stderr || String(err ?? "No output");
        if (diagnostics && out) {
          try {
            text = display(
              vscode,
              diagnostics,
              folders[0].uri.fsPath,
              JSON.parse(out),
            );
          } catch {
            text =
              "Could not read evidence. Verify the installed MergeProof version.";
            err = { code: 3 };
          }
        }
        channel.replace(text);
        resolve({ status: err?.code ?? 0, text });
        if (err?.code === "ENOENT")
          vscode.window.showErrorMessage(
            "Install the MergeProof CLI and restart VS Code.",
          );
      },
    ),
  );
}
exports.review = review;
exports.activate = (context) => {
  const vscode = require("vscode");
  const channel = vscode.window.createOutputChannel("MergeProof");
  const diagnostics = vscode.languages.createDiagnosticCollection("MergeProof");
  let generation = 0;
  const clear = () => {
    generation++;
    diagnostics.clear();
  };
  const start = (withEvidence) => {
    clear();
    const current = generation;
    return review(
      vscode,
      channel,
      execFile,
      launcher,
      withEvidence ? diagnostics : undefined,
      () => current === generation,
    );
  };
  context.subscriptions.push(
    channel,
    diagnostics,
    vscode.commands.registerCommand("mergeproof.evidence", () => start(true)),
    vscode.commands.registerCommand("mergeproof.clear", clear),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (event.document.uri.scheme === "file" && event.contentChanges.length)
        clear();
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(clear),
    vscode.commands.registerCommand("mergeproof.review", () => start(false)),
  );
};

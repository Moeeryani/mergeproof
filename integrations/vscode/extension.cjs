const { execFile } = require("node:child_process");
const { win32 } = require("node:path");
const { existsSync } = require("node:fs");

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
function review(vscode, channel, run = execFile, resolveCommand = launcher) {
  const folders = vscode.workspace.workspaceFolders;
  if (
    !vscode.workspace.isTrusted ||
    folders?.length !== 1 ||
    folders[0].uri.scheme !== "file"
  )
    return vscode.window.showWarningMessage(
      "Open one trusted local Git project.",
    );
  const [bin, ...args] = resolveCommand();
  channel.show(true);
  channel.replace("Inspecting committed revisions…\n");
  return new Promise((resolve) =>
    run(
      bin,
      [...args, "audit", "HEAD", "--deep"],
      {
        cwd: folders[0].uri.fsPath,
        timeout: 120000,
        maxBuffer: 8e6,
        shell: false,
      },
      (err, out, stderr) => {
        const text = out || stderr || String(err ?? "No output");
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
  context.subscriptions.push(
    channel,
    vscode.commands.registerCommand("mergeproof.review", () => {
      return review(vscode, channel);
    }),
  );
};

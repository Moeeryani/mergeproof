const { execFile } = require("node:child_process");
function review(vscode, channel, run = execFile) {
  const folders = vscode.workspace.workspaceFolders;
  if (
    !vscode.workspace.isTrusted ||
    folders?.length !== 1 ||
    folders[0].uri.scheme !== "file"
  )
    return vscode.window.showWarningMessage(
      "Open one trusted local Git project.",
    );
  channel.show(true);
  channel.replace("Inspecting committed revisions…\n");
  return new Promise((resolve) =>
    run(
      "mergeproof",
      ["audit", "HEAD", "--deep"],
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

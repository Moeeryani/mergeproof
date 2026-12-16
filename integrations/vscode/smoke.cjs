const vscode = require("vscode");
const assert = require("node:assert/strict");
exports.run = async () => {
  const result = await vscode.commands.executeCommand("mergeproof.review");
  assert.equal(result.status, 1, JSON.stringify(result));
  assert.match(result.text, /BLOCK/);
  assert.match(result.text, /checkout-limit/);
  const evidence = await vscode.commands.executeCommand("mergeproof.evidence");
  assert.equal(evidence.status, 1, evidence.text);
  assert.match(evidence.text, /merge-induced/);
  const checkout = vscode.Uri.joinPath(
    vscode.workspace.workspaceFolders[0].uri,
    "checkout.ts",
  );
  const diagnostics = () =>
    vscode.languages
      .getDiagnostics(checkout)
      .filter((d) => d.source === "MergeProof");
  assert.ok(
    diagnostics().some(
      (d) => d.range.start.line === 1 && d.code === "source-constraint",
    ),
  );
  await vscode.commands.executeCommand("mergeproof.clear");
  assert.equal(diagnostics().length, 0);
  console.log("Verified MergeProof command in VS Code " + vscode.version);
};

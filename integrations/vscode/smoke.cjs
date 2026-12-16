const vscode = require("vscode");
const assert = require("node:assert/strict");
exports.run = async () => {
  const result = await vscode.commands.executeCommand("mergeproof.review");
  assert.equal(result.status, 1, JSON.stringify(result));
  assert.match(result.text, /BLOCK/);
  assert.match(result.text, /checkout-limit/);
  console.log("Verified MergeProof command in VS Code " + vscode.version);
};

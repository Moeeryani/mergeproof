import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const client = new Client({ name: "mergeproof-smoke", version: "1.0.0" });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [resolve("skills/mergeproof/scripts/mcp.mjs")],
  cwd: resolve(process.argv[2]),
});
try {
  await client.connect(transport);
  const tools = await client.listTools();
  assert.deepEqual(
    tools.tools.map((t) => t.name),
    ["doctor", "audit", "graph"],
  );
  for (const [name, re] of [
    ["audit", /checkout-limit/],
    ["graph", /digraph/],
    ["doctor", /feature/],
  ]) {
    const result = await client.callTool({
      name,
      arguments: name === "doctor" ? {} : { source: "feature", target: "main" },
    });
    assert.match(result.content[0].text, re);
  }
  console.log("MCP initialization, list, doctor, audit and graph passed");
} finally {
  await client.close();
}

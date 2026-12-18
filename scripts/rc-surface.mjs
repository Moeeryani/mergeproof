// Inspect a trusted package root without installing dependencies or invoking PR mode.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const keys = (value) => Object.keys(value).sort();
const types = (value) =>
  Object.fromEntries(
    keys(value).map((k) => [
      k,
      Array.isArray(value[k])
        ? "array"
        : value[k] === null
          ? "null"
          : typeof value[k],
    ]),
  );

function invoke(file, args, status = 0, input = "") {
  const r = spawnSync(process.execPath, [file, ...args], {
    encoding: "utf8",
    input,
    timeout: 60000,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  assert.equal(r.status, status, r.stderr || args.join(" "));
  return r.stdout.trim();
}

export async function surface(root) {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const { name, version, type, license, main, bin, engines } = pkg;
  assert.equal(name, "@moeeryani/mergeproof");
  for (const key of [
    "dependencies",
    "optionalDependencies",
    "peerDependencies",
    "bundledDependencies",
    "bundleDependencies",
    "exports",
    "imports",
  ]) {
    assert(!Object.hasOwn(pkg, key), "Review package field " + key);
  }
  for (const hook of [
    "preinstall",
    "install",
    "postinstall",
    "prepublish",
    "prepublishOnly",
    "prepack",
    "postpack",
    "prepare",
    "preprepare",
    "postprepare",
    "publish",
    "postpublish",
  ]) {
    assert(
      !Object.hasOwn(pkg.scripts ?? {}, hook),
      "Unexpected lifecycle hook " + hook,
    );
  }
  const api = await import(pathToFileURL(resolve(root, main)));
  const cli = resolve(root, bin.mergeproof);
  assert.equal(invoke(cli, ["--version"]), version);
  const help = invoke(cli, ["--help"]);
  const options = [...new Set(help.match(/--[a-z][a-z-]*/g))].sort();
  const examples = {};
  for (const [mode, args, status] of [
    ["legacy", [], 0],
    ["evidence", ["--evidence"], 0],
    ["strict", ["--evidence", "--block-on-review"], 1],
  ]) {
    const report = JSON.parse(invoke(cli, ["demo", "--json", ...args], status));
    assert.equal(report.version, version);
    const { verdict, overview, decision } = report;
    const summary = {
      status,
      verdict,
      report: types(report),
      finding: types(report.findings[0]),
    };
    if (mode !== "legacy") {
      assert.equal(overview.verdict, verdict);
      const signal = decision.signals[0];
      Object.assign(summary, {
        schemaVersion: overview.schemaVersion,
        overview: types(overview),
        decision: types(decision),
        coverage: types(decision.coverage.views[0]),
        signal: types(signal),
        evidence: signal.evidence,
        attribution: signal.attribution,
        rule: signal.rule,
        legacyVerdict: decision.legacyVerdict,
      });
    }
    examples[mode] = summary;
  }
  const protocols = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
  const requests = protocols.map((protocolVersion) => ({
    method: "initialize",
    params: { protocolVersion },
  }));
  requests.push({ method: "tools/list", params: {} });
  const input = requests
    .map(
      (request, id) =>
        JSON.stringify({ jsonrpc: "2.0", id: id + 1, ...request }) + "\n",
    )
    .join("");
  const messages = invoke(
    resolve(root, "skills/mergeproof/scripts/mcp.mjs"),
    [],
    0,
    input,
  )
    .split(/\r?\n/)
    .map(JSON.parse);
  assert.equal(messages.length, requests.length);
  const results = messages.map((m, i) => {
    assert.equal(m.id, i + 1);
    assert.equal(m.jsonrpc, "2.0");
    assert(!m.error);
    return m.result;
  });
  for (const [i, p] of protocols.entries()) {
    assert.equal(results[i].protocolVersion, p);
    assert.equal(results[i].serverInfo.version, version);
  }
  const tools = results
    .at(-1)
    .tools.map(({ name, inputSchema, annotations }) => ({
      name,
      inputSchema,
      annotations,
    }));
  return {
    package: { name, type, license, main, bin, engines },
    api: types(api),
    options,
    examples,
    mcp: { protocols, tools },
  };
}

export const frozen = JSON.parse(
  readFileSync(new URL("../docs/releases/v0.4.0-api.json", import.meta.url)),
);
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const root = resolve(process.argv[2] ?? ".");
  assert.deepEqual(await surface(root), frozen);
  console.log("Package, ESM, CLI, checkout report and MCP checks passed");
}

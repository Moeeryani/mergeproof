// Use Node to select files so this works without shell globs on Windows.
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const run = (...args) =>
  execFileSync(process.execPath, ["--test", "--test-concurrency=4", ...args], {
    cwd,
    stdio: "inherit",
  });

const integration = "integrations.test.mjs";
const suites = readdirSync(new URL("../tests/", import.meta.url))
  .filter((name) => name.endsWith(".test.mjs") && name !== integration)
  .sort()
  .map((name) => "tests/" + name);

run(...suites);
console.log("Running local integrations only. Composite Action excluded.");
run("--test-name-pattern=MCP stdio|editor |pre-push", "tests/" + integration);

import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

// Git for Windows provides sh even on machines without symlink privileges.
export const shellOptions = {
  skip: process.platform === "win32" && spawnSync("sh", ["-c", "exit 0"]).error
    ? "sh unavailable" : false,
};

export function shellPath(dir) {
  const quote = (file) => "'" + file.replaceAll("\\", "/").replaceAll("'", "'\\''") + "'";
  const cli = resolve("skills/mergeproof/scripts/cli.mjs");
  writeFileSync(join(dir, "mergeproof"),
    '#!/bin/sh\nexec ' + quote(process.execPath) + ' ' + quote(cli) + ' "$@"\n',
    { mode: 0o755 });
  return dir + delimiter + process.env.PATH;
}

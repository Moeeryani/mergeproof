import { readFileSync, writeFileSync } from "node:fs";
import { audit } from "./audit.mjs";
import { runner, localEnv } from "./git-session.mjs";
import { createIndex, scanContext } from "./scan-cache.mjs";

// Private child protocol. No execution, model or extension options cross it.
try {
  const { source, target, cwd, cacheDir, limits } = JSON.parse(
    readFileSync(0, "utf8"),
  );
  const index = createIndex(
    { cacheDir, cacheBytes: limits.cacheBytes },
    runner(cwd, localEnv()),
  );
  const report = audit(source, target, {
    cwd,
    impact: true,
    evidence: true,
    [scanContext]: { limits, index },
  });
  index.save();
  const views = report.baseReports ?? [report];
  report.performance = {
    status: "completed",
    limits,
    cache: index.stats,
    views: views.map((v) => ({
      base: v.base,
      schedule: v.schedule,
      gaps: v.gaps,
    })),
    peakRssKiB: process.resourceUsage().maxRSS,
  };
  const data = JSON.stringify(report);
  if (Buffer.byteLength(data) > limits.reportBytes)
    throw Error("Report byte limit exceeded");
  writeFileSync("report.json", data, { mode: 0o600, flag: "wx" });
} catch (error) {
  const message =
    error.status !== undefined || error.code
      ? "Git, cache or filesystem operation failed"
      : error.message;
  writeFileSync("failure.json", JSON.stringify(String(message).slice(0, 512)), {
    mode: 0o600,
    flag: "wx",
  });
  process.exitCode = 1;
}

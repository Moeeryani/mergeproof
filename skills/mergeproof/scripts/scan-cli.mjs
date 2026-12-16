import { writeFileSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";
import { scan } from "./scan.mjs";
import { summary } from "./report.mjs";

export const scanFlags = Object.fromEntries(
  ["memory-mb", "timeout-ms", "max-modules", "cache-dir"].map((k) => [
    k,
    { type: "string" },
  ]),
);
export async function scanCommand(args, v) {
  if (args.length !== 3) throw Error("Expected scan SOURCE TARGET");
  for (const name of Object.keys(v))
    if (!Object.hasOwn(scanFlags, name) && !["json", "output"].includes(name))
      throw Error("--" + name + " unavailable for scan");
  const number = (k) => (v[k] === undefined ? undefined : Number(v[k]));
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    const r = await scan(args[1], args[2], {
      signal: controller.signal,
      cacheDir: v["cache-dir"],
      maxModules: number("max-modules"),
      memoryMb: number("memory-mb"),
      timeoutMs: number("timeout-ms"),
    });
    const json = JSON.stringify(r, null, 2);
    if (v.output !== undefined)
      writeFileSync(v.output, json + "\n", { flag: "wx", mode: 0o600 });
    if (v.json) console.log(json);
    else {
      const { status, elapsedMs, cache, views } = r.performance;
      const lines = [
        status === "completed"
          ? summary(r)
          : "MergeProof / INCOMPLETE\n" + r.gaps.join("\n"),
        "Scan " + status + " · " + elapsedMs + " ms",
      ];
      if (cache)
        lines.push(
          "Cache " +
            cache.state +
            " · " +
            cache.modelHits +
            " hits · " +
            cache.modelMisses +
            " misses · " +
            cache.shared +
            " shared references" +
            (cache.notStored
              ? " · " + cache.notStored + " entries not cached"
              : "") +
            (cache.writeFailed ? " · write failed" : ""),
        );
      for (const { schedule: s } of views ?? [])
        if (s)
          lines.push(
            s.selected +
              " modules selected · " +
              s.omitted +
              " omitted · " +
              s.changedOmitted +
              " changed modules omitted · " +
              s.workspace.rootCount +
              " project roots",
          );
      console.log(stripVTControlCharacters(lines.join("\n")));
    }
    process.exitCode = {
      PASS: 0,
      REVIEW: 0,
      BLOCK: 1,
      CONFLICT: 2,
      INCOMPLETE: 3,
    }[r.verdict];
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

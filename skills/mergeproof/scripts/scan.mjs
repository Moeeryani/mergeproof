import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { availableParallelism, tmpdir, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { removeTemp } from "./cleanup.mjs";

const worker = fileURLToPath(new URL("./scan-worker.mjs", import.meta.url));
const machineMiB = Math.floor(
  (process.constrainedMemory?.() || totalmem()) / 1048576,
);
const capacity = Math.max(
  1,
  Math.min(4, availableParallelism(), Math.floor(machineMiB / 512)),
);
const pending = [];
let running = 0;

function integer(n, min, max, name) {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw Error("Expected " + name + " in " + min + ".." + max);
  return n;
}
function limitsFor({ memoryMb, maxModules, timeoutMs }) {
  const heap = integer(
    memoryMb ?? Math.max(96, Math.min(384, Math.floor(machineMiB / 4))),
    96,
    1536,
    "memory-mb",
  );
  const ratio = Math.min(1, heap / 384);
  // Larger scans require explicit consent to both a higher module count
  // and a larger heap. Keep the default and the other byte budgets fixed.
  const modules = integer(maxModules ?? 3000, 1, 12000, "max-modules");
  return {
    memoryMb: heap,
    modules: Math.min(modules, Math.floor((3000 * heap) / 384)),
    requestedModules: modules,
    blobBytes: Math.floor(32e6 * ratio),
    indexBytes: Math.floor(16e6 * ratio),
    cacheBytes: Math.floor(12e6 * ratio),
    reportBytes: Math.floor(16e6 * ratio),
    indexEdges: Math.floor(50000 * ratio),
    indexFiles: Math.floor(20000 * ratio),
    pythonBatch: Math.floor(400 * ratio),
    timeoutMs: integer(timeoutMs ?? 60000, 1, 600000, "timeout-ms"),
    workerLimit: capacity,
  };
}
function publish(dir, cacheDir) {
  if (!existsSync(cacheDir))
    mkdirSync(cacheDir, { mode: 0o700, recursive: true });
  const stage = join(cacheDir, "." + randomUUID());
  copyFileSync(join(dir, "next-index"), stage, constants.COPYFILE_EXCL);
  try {
    renameSync(stage, join(cacheDir, "mergeproof-v1.json"));
  } finally {
    if (existsSync(stage)) unlinkSync(stage);
  }
}

function runNext() {
  while (running < capacity && pending.length) {
    const fn = pending.shift();
    running++;
    fn();
  }
}

// One process per comparison. Its private temporary root belongs to the
// supervisor, so even a hard stop can clean up the scratch Git repository.
export async function scan(source, target, options = {}) {
  const { cwd = process.cwd(), signal, cacheDir } = options;
  for (const flag of Object.keys(options))
    if (
      ![
        "cwd",
        "signal",
        "cacheDir",
        "memoryMb",
        "timeoutMs",
        "maxModules",
      ].includes(flag)
    )
      throw Error("Unsupported scan option " + flag);
  if (
    [source, target].some(
      (x) =>
        typeof x !== "string" ||
        !x ||
        x.startsWith("-") ||
        x.includes("\0") ||
        x.length > 4096,
    )
  )
    throw Error("Expected two local revisions");
  if (cacheDir !== undefined && (typeof cacheDir !== "string" || !cacheDir))
    throw Error("Expected cache directory");
  if (signal !== undefined && !(signal instanceof AbortSignal))
    throw Error("Expected AbortSignal");
  const limits = limitsFor(options);
  const input = {
    source,
    target,
    limits,
    cwd: resolve(cwd),
    cacheDir: cacheDir ? resolve(cwd, cacheDir) : undefined,
  };
  const start = performance.now();
  return new Promise((done, reject) => {
    let child,
      dir,
      stopped,
      started = false,
      finished = false;
    const failure = (status, message) => ({
      source,
      target,
      verdict: "INCOMPLETE",
      gaps: [message],
      performance: { status, limits },
    });
    function finish(error, report) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      try {
        if (dir) removeTemp(dir);
        if (error) reject(error);
        else {
          report.performance.elapsedMs = Math.round(performance.now() - start);
          done(report);
        }
      } catch (e) {
        reject(e);
      } finally {
        if (started) {
          running--;
          runNext();
        }
      }
    }
    function stop(reason) {
      if (stopped || finished) return;
      stopped = failure(
        reason,
        reason === "timeout" ? "Scan deadline exceeded" : "Scan cancelled",
      );
      if (!started) {
        const i = pending.indexOf(begin);
        if (i >= 0) pending.splice(i, 1);
        finish(null, stopped);
      } else if (child?.pid) {
        try {
          if (process.platform === "win32") child.kill("SIGKILL");
          else process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }
    }
    function cancel() {
      stop("cancelled");
    }
    function begin() {
      started = true;
      try {
        dir = mkdtempSync(join(tmpdir(), "mergeproof-scan-"));
        child = spawn(
          process.execPath,
          ["--max-old-space-size=" + limits.memoryMb, worker],
          {
            cwd: dir,
            env: {
              ...process.env,
              TMPDIR: dir,
              TEMP: dir,
              TMP: dir,
              NODE_OPTIONS: "",
            },
            stdio: ["pipe", "ignore", "ignore"],
            detached: process.platform !== "win32",
            windowsHide: true,
          },
        );
        child.stdin.on("error", () => {});
        child.on("error", (e) => finish(e));
        child.on("close", (code) => {
          if (finished) return;
          try {
            if (stopped) return finish(null, stopped);
            if (code !== 0) {
              const file = join(dir, "failure.json");
              const message = existsSync(file)
                ? JSON.parse(readFileSync(file))
                : "Worker exited unexpectedly. Check memory and system limits.";
              return finish(null, failure("failed", message));
            }
            const report = JSON.parse(readFileSync(join(dir, "report.json")));
            if (input.cacheDir && !report.performance.cache.unchanged) {
              try {
                publish(dir, input.cacheDir);
              } catch {
                report.performance.cache.writeFailed = true;
              }
            }
            finish(null, report);
          } catch (e) {
            finish(e);
          }
        });
        child.stdin.end(JSON.stringify(input));
      } catch (e) {
        finish(e);
      }
    }
    const timer = setTimeout(() => stop("timeout"), limits.timeoutMs);
    if (signal?.aborted) return cancel();
    if (pending.length >= 64)
      return finish(
        null,
        failure("busy", "Scan queue limited to 64 pending comparisons"),
      );
    signal?.addEventListener("abort", cancel, { once: true });
    pending.push(begin);
    runNext();
  });
}

export async function scanMany(pairs, { workers = capacity, ...options } = {}) {
  integer(workers, 1, 4, "workers");
  if (
    !Array.isArray(pairs) ||
    pairs.length > 64 ||
    pairs.some((p) => !Array.isArray(p) || p.length !== 2)
  )
    throw Error("Expected up to 64 revision pairs");
  const results = [];
  let next = 0;
  async function consume() {
    while (next < pairs.length) {
      const i = next++;
      results[i] = await scan(...pairs[i], options);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(capacity, workers, pairs.length) }, consume),
  );
  return results;
}

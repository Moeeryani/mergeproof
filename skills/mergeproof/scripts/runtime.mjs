import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { posix as path } from "node:path";

const image =
  "node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498";
// Only this fixed launcher sees archive data. Repository code runs in a child
// with no access to the host checkout, Docker socket or parent environment.
const launch = `
const fs=require('node:fs'),p=require('node:path')
const {files,test}=JSON.parse(fs.readFileSync(0))
for(const [file,data] of files){
 fs.mkdirSync(p.dirname(file),{recursive:true})
 fs.writeFileSync(file,Buffer.from(data,'base64'),{flag:'wx'})
}
const result=require('node:child_process').spawnSync(process.execPath,['--test','--','./'+test],{stdio:'ignore',timeout:20000})
process.exit(result.status===0?0:result.status===1?10:11)
`;
export function runtime(r, store, test) {
  const valid = (f) =>
    f &&
    path.normalize(f) === f &&
    !path.isAbsolute(f) &&
    !f.split("/").some((k) => [".", "..", ".git", ""].includes(k));
  if (!valid(test) || !/\.[cm]?js$/.test(test))
    throw Error("Expected a repository-relative Node test path");
  const states = {};
  r.runtime = { test, image, states };
  const testId = store.tree(r.target).get(test)?.id;
  for (const [name, ref] of Object.entries({
    target: r.target,
    source: r.source,
    candidate: r.tree,
  })) {
    const entries = store.tree(ref);
    const current = entries.get(test)?.id;
    if (!current || testId !== current) {
      states[name] = "test missing or changed";
      continue;
    }

    if (
      entries.size > 3000 ||
      [...entries].some(([f, e]) => !valid(f) || !e.mode.startsWith("100"))
    ) {
      states[name] = "unsupported snapshot";
      continue;
    }
    const id = "mergeproof-" + randomUUID();
    try {
      store.preload(ref, [...entries.keys()]);
      const files = [...entries.keys()].map((f) => [
        f,
        store.blob(ref, f).toString("base64"),
      ]);
      const cmd = [
        "run",
        "--rm",
        "--name",
        id,
        "--pull=never",
        "-i",
        "--network=none",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--pids-limit=64",
        "--memory=256m",
        "--cpus=1",
        "--user=65534:65534",
        "--tmpfs",
        "/work:rw,nosuid,nodev,noexec,size=48m,mode=1777",
        "--workdir=/work",
        "--entrypoint=node",
        image,
        "-e",
        launch,
      ];
      const result = spawnSync("docker", cmd, {
        input: JSON.stringify({ files, test }),
        timeout: 30000,
        stdio: ["pipe", "ignore", "ignore"],
      });
      if (result.error?.code === "ETIMEDOUT")
        spawnSync("docker", ["rm", "-f", id], {
          timeout: 5000,
          stdio: "ignore",
        });
      states[name] =
        result.status === 0
          ? "pass"
          : result.status === 10
            ? "fail"
            : "runner error";
    } catch {
      states[name] = "snapshot unavailable";
    }
  }
  if (Object.values(states).some((v) => !["pass", "fail"].includes(v)))
    r.gaps.push(
      "Runtime evidence incomplete. Check Docker, pinned image, test identity and snapshot limits.",
    );
  else if (states.candidate === "fail") {
    const combined = states.source === "pass" && states.target === "pass";
    r.findings.push({
      rule: "runtime-test",
      level: states.target === "pass" ? "break" : "review",
      file: test,
      message: combined
        ? "Both parents pass. Combined test failed."
        : "Test failed on candidate. Compare parent failures.",
      states,
    });
  }
}

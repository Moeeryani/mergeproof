import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { posix as path } from "node:path";

const nodeImage =
  "node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498";
// Only this fixed launcher sees archive data. Repository code runs in a child
// with no access to the host checkout, Docker socket or parent environment.
const launch = `
const fs=require('node:fs'),p=require('node:path')
const {files,test,runner}=JSON.parse(fs.readFileSync(0))
for(const [file,data] of files){
 fs.mkdirSync(p.dirname(file),{recursive:true})
 fs.writeFileSync(file,Buffer.from(data,'base64'),{flag:'wx'})
}
const args=runner==='jest'?['/opt/mergeproof/node_modules/jest/bin/jest.js','--runInBand','--runTestsByPath','./'+test]:runner==='vitest'?['/opt/mergeproof/node_modules/vitest/vitest.mjs','run','--globals','--maxWorkers=1','--minWorkers=1','./'+test]:['--test','--','./'+test]
const result=require('node:child_process').spawnSync(process.execPath,args,{stdio:'ignore',timeout:40000})
process.exit(result.status===0?0:result.status===1?10:11)
`;
const pythonImage =
  "python:3.12-alpine@sha256:bc21b0346f531d55bcf3759f1f03df668fa0f0ba6bb1f5fa50f395f9dd680ea7";
const pythonLaunch = `
import sys,json,base64,pathlib,subprocess
data=json.load(sys.stdin)
for f,encoded in data['files']:
 p=pathlib.Path(f)
 p.parent.mkdir(exist_ok=True,parents=True)
 with p.open("xb") as dest: dest.write(base64.b64decode(encoded))
args=[sys.executable,"-B","-m",data['runner'],"./"+data['test']]
if data['runner']=="phpunit":args=["/opt/mergeproof/phpunit","./"+data["test"]]
r=subprocess.run(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,stdin=subprocess.DEVNULL,timeout=40)
sys.exit({0:0,1:10}.get(r.returncode,11))
`;
export function classify(states) {
  const { base, target, source, candidate } = states;
  if (Object.values(states).includes("unstable")) return "unstable";
  if (
    ![base, target, source, candidate].every(
      (v) => v === "pass" || v === "fail",
    )
  )
    return "incomplete";
  if (candidate === "pass")
    return [base, target, source].includes("fail") ? "fixed" : "passing";
  if (target === "fail") return "existing";
  if (source === "fail") return "incoming";
  return "integration";
}
export function runtime(
  r,
  store,
  test,
  {
    repeat = 1,
    runner = test.endsWith(".py") ? "unittest" : "node",
    image: custom,
  } = {},
) {
  if (!Number.isInteger(+repeat) || +repeat < 1 || +repeat > 3)
    throw Error("Repeat count must be 1–3");
  const node = ["node", "jest", "vitest"].includes(runner);
  if (!node && !["unittest", "pytest", "phpunit"].includes(runner))
    throw Error("Unsupported test runner");
  const image =
    custom ??
    (runner === "node"
      ? nodeImage
      : runner === "unittest"
        ? pythonImage
        : null);
  if (
    !image ||
    !/^(?:sha256:[a-f0-9]{64}|[a-z0-9][a-z0-9._:/-]*@sha256:[a-f0-9]{64})$/.test(
      image,
    )
  )
    throw Error(
      "Provide a trusted local runner image by sha256 ID or pinned digest",
    );

  const valid = (f) =>
    f &&
    path.normalize(f) === f &&
    !path.isAbsolute(f) &&
    !f.split("/").some((k) => [".", "..", ".git", ""].includes(k));
  if (
    !valid(test) ||
    !(node ? /\.[cm]?js$/ : runner === "phpunit" ? /\.php$/ : /\.py$/).test(
      test,
    )
  )
    throw Error("Expected a repository-relative test path matching the runner");
  const states = {};
  const attempts = {};
  r.runtime = { test, runner, image, states, attempts };
  const testId = store.tree(r.target).get(test)?.id;
  for (const [name, ref] of Object.entries({
    base: r.base,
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
    const runs = (attempts[name] = []);
    for (let i = 0; i < +repeat; i++) {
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
          "--tmpfs",
          "/tmp:rw,nosuid,nodev,noexec,size=32m,mode=1777",
          "--env",
          "HOME=/tmp",
          "--workdir=/work",
          "--entrypoint=" + (node ? "node" : "python3"),
          image,
          ...(node ? ["-e", launch] : ["-I", "-c", pythonLaunch]),
        ];
        const result = spawnSync("docker", cmd, {
          input: JSON.stringify({ files, test, runner }),
          timeout: 60000,
          stdio: ["pipe", "ignore", "ignore"],
        });
        if (result.error?.code === "ETIMEDOUT")
          spawnSync("docker", ["rm", "-f", id], {
            timeout: 5000,
            stdio: "ignore",
          });
        runs.push(
          result.status === 0
            ? "pass"
            : result.status === 10
              ? "fail"
              : result.error?.code === "ETIMEDOUT"
                ? "container timeout"
                : "runner error",
        );
      } catch {
        runs.push("snapshot unavailable");
      }
    }
    states[name] = new Set(runs).size === 1 ? runs[0] : "unstable";
  }
  r.runtime.classification = classify(states);
  if (["unstable", "incomplete"].includes(r.runtime.classification))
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

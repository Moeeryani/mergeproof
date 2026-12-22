// Offline replay against clean bare clones. Upstream code is input data only.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [previous, current, ...repos] = process.argv.slice(2);
const candidate = repos.at(-1) === "--rc7" ? 7 : 6;
if (candidate === 7) repos.pop();
const packages = await Promise.all([previous, current].map((root) =>
  import(pathToFileURL(resolve(root, "skills/mergeproof/scripts/audit.mjs")))));
const plan = readFileSync(new URL("PLAN.md", import.meta.url), "utf8");
const pins = [...plan.matchAll(/^- ([\w.-]+\/[\w.-]+) ([0-9a-f]{40})$/gm)];
assert.equal(pins.length, 2);
assert.equal(repos.length, pins.length);
const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1", GIT_NO_LAZY_FETCH: "1",
  GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null" };
const gitAt = (cwd) => (...args) => execFileSync("git", args, {
  cwd, env, encoding: "utf8", maxBuffer: 32e6, stdio: ["ignore", "pipe", "pipe"],
}).trimEnd();
const local = gitAt(fileURLToPath(new URL("../../../", import.meta.url)));
const seen = new Set(local("grep", "-hoE", "[0-9a-f]{40}", "c103bf7", "--", "benchmark").split("\n"));
assert.equal(seen.size, 63378);

function checkPin(i, read) {
  if (i === 0) {
    const src = read("index.js"), test = read("test/index-test.js");
    assert.match(src, /if \(req\.query\.limit > _maxLimit\)\s+req\.query\.limit = _maxLimit;/);
    for (const [name, size, cap] of [["first", 10, 20], ["second", 30, 40]]) {
      assert(test.includes(name + "Middleware = paginate.middleware(" + size + ", " + cap + ");"));
      const lines = test.slice(test.indexOf("it('maxLimit in previous calls'")).split("\n");
      assert(lines.some((line, j) => line.includes("limit: '100'") &&
        lines[j + 1].includes(name + "Middleware(req,") &&
        lines[j + 2].includes("req.query.limit.should.equal(" + cap + ");")));
    }
  } else {
    const test = read("tests/index.js").split("it('first page with page and limit, limit > doc.length',")[1].split("it('")[0];
    for (const part of ["limit: 200", "expect(result.docs).to.have.length(100)",
      "expect(result.totalDocs).to.equal(100)", "expect(result.limit).to.equal(200)"])
      assert(test.includes(part), part);
    assert(read("src/index.js").includes("meta[labelLimit] = limit;"));
  }
}

// Inspect only the two pinned repairs. These are source facts, not test executions.
function repairState(i, read) {
  if (i === 0) {
    const code = read("index.js");
    const offset = code.indexOf("req.skip = req.offset =");
    const cap = code.indexOf("if (req.query.limit > _maxLimit)");
    assert(offset > 0 && cap > 0);
    const fallback = code.includes("parseInt(req.query.limit, 10) || 0 : _limit");
    assert.equal(fallback, offset > cap);
    if (fallback) {
      const test = read("test/index-test.js");
      assert.match(test, /page: 'notInt', limit: 'notInt'[\s\S]{0,350}req\.offset\.should\.equal\(0\)/);
    }
    return fallback ? "normalized-before-offset" : "offset-before-cap";
  }
  const code = read("src/index.js");
  assert(code.includes("this.countDocuments(query, countOptions)"));
  const isolated = code.includes("const { limit: _l, skip: _s, ...countOptions } = queryOptions || {};");
  assert(code.includes("this[customFind](query, projection, " + (isolated ? "queryOptions" : "countOptions") + ")"));
  if (isolated) {
    const test = read("tests/index.js").split("it('should not pass limit from options.options to countDocuments'")[1];
    for (const text of ["expect(result.docs).to.have.length(10)", "expect(result.totalDocs).to.equal(50)",
      "expect(result.totalPages).to.equal(5)"]) assert(test.includes(text));
  }
  return isolated ? "count-excludes-limit" : "shared-query-options";
}

// Post-replay checks on the exceptions. These are regression assertions,
// not independent labels. Keep the preselected merge set unchanged.
const incoming = "d4d8db5382f8c1ba981ed3037673accda54901e0";
const conflict = "d5b84d48919242e42173f325c53da2a876d83918";
function versions(read) {
  const manifest = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  return [manifest.version, lock.version, lock.packages[""].version];
}

for (const [i, [, project, tip]] of pins.entries()) {
  const cwd = resolve(repos[i]), git = gitAt(cwd);
  assert.equal(git("rev-parse", "--is-bare-repository"), "true");
  assert.equal(git("rev-parse", "--is-shallow-repository"), "false");
  const read = (ref) => (file) => git("cat-file", "blob", ref + ":" + file);
  const commits = git("rev-list", tip).split("\n");
  assert.equal(commits.length, [98, 356][i]);
  for (const id of commits) {
    assert(!seen.has(id), "overlapping commit " + id);
    seen.add(id);
  }
  checkPin(i, read(tip));
  const repair = ["5ab3be677cad34c85c3922ea4c74edc364343f84", "5e8d381b8e48b590b73a046e4d47184579e04e6a"][i];
  const merges = git("rev-list", "--first-parent", "--min-parents=2", "--max-parents=2",
    "--max-count=20", tip).split("\n");
  assert.equal(merges.length, [19, 20][i]);
  assert(merges.includes(repair));
  if (i === 1) assert(merges.includes(incoming) && merges.includes(conflict));
  for (const merge of merges) {
    const [target, source] = git("show", "-s", "--format=%P", merge).split(" ");
    const base = git("merge-base", "--all", target, source);
    assert.match(base, /^[a-f0-9]{40}$/);
    const actual = git("rev-parse", merge + "^{tree}");
    function construct(left, right) {
      try {
        const tree = git("merge-tree", "--write-tree", left, right);
        assert.match(tree, /^[a-f0-9]{40}$/);
        return tree;
      } catch (e) {
        if (e.status !== 1 || !e.stdout) throw e;
        return null;
      }
    }
    const tree = construct(target, source);
    const reverseTree = construct(source, target);
    if (merge === incoming) {
      assert.equal(tree, actual);
      for (const ref of [base, source])
        assert.deepEqual(versions(read(ref)), ["1.8.5", "1.8.5", "1.8.5"]);
      for (const ref of [target, actual])
        assert.deepEqual(versions(read(ref)), ["1.9.0", "1.8.5", "1.8.5"]);
    }
    const observations = packages.map(({ audit }, j) => {
      function inspect(a, b, expected, recorded = false) {
        const r = audit(a, b, { cwd, deep: true, evidence: true, ...(recorded ? { actual: merge } : {}) });
        assert.equal(r.version, "0.4.0-rc." + (j ? candidate : 5));
        assert.equal(r.tree, expected);
        assert.equal(r.base, base);
        assert.equal(r.dirty, false);
        if (merge === conflict)
          assert.deepEqual([...r.conflicts].sort(), ["CHANGELOG.md", "package.json"]);
        if (merge === incoming && a === target && !recorded) {
          assert.equal(r.verdict, "REVIEW");
          assert.equal(r.findings.length, 2);
          const pointers = r.findings.map((hit) => {
            const item = r.discovery.suggestions.find((s) => s.id === hit.id);
            assert.equal(hit.rule, "inferred-equal");
            assert.deepEqual(hit.states, { base: "pass", target: "pass", source: "mismatch", candidate: "mismatch" });
            assert.deepEqual(item.left, { file: "package.json", pointer: "/version" });
            assert.equal(item.right.file, "package-lock.json");
            return item.right.pointer;
          });
          assert.deepEqual(pointers.sort(), ["/packages//version", "/version"]);
        }
        const { complete, views } = r.decision.coverage;
        return { verdict: r.verdict, complete, gaps: views[0].gaps,
          rules: r.findings.map((f) => f.rule).sort(), conflicts: r.conflicts.length };
      }
      return { forward: inspect(source, target, tree), reverse: inspect(target, source, reverseTree),
        recorded: inspect(source, target, actual, true) };
    });
    const result = { project, merge, target, source, base, tree, reverseTree, actual,
      sameTree: actual === tree, rc5: observations[0], ["rc" + candidate]: observations[1] };
    if (merge === repair) {
      assert(tree);
      const states = Object.fromEntries(Object.entries({ base, target, source, tree, actual })
        .map(([name, ref]) => [name, repairState(i, read(ref))]));
      assert.equal(states.base, states.target);
      assert.notEqual(states.target, states.source);
      assert.equal(states.source, states.tree);
      assert.equal(states.tree, states.actual);
      result.repair = states;
    }
    console.log(JSON.stringify(result));
  }
}

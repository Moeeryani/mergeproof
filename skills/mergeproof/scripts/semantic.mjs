import {guardCases} from "./guard-probes.mjs";
import { getHeapStatistics } from "node:v8";
import { moduleCoverage } from "./coverage.mjs";
import { paginationConsumer, paginationGuard } from "./pagination.mjs";
import { numericValue } from "./numeric.mjs";
import { prioritize } from "./prioritize.mjs";
import { impactGraph } from "./impact.mjs";
import { property } from "./business.mjs";
import { pythonCommand } from "./python.mjs";
import { checkRoutes } from "./routes.mjs";
import { mismatch } from "./binding.mjs";
import { interfaces } from "./interfaces.mjs";
import { javascript } from "./javascript.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { posix as path } from "node:path";

const code = /\.(?:[cm]?[jt]sx?|py)$/;
const skip =
  /(?:^|\/)(node_modules|vendor|dist|build|fixtures|__fixtures__|\.yarn|\.git)\/|\.min\.js$/;
const supported = (f) => code.test(f) && !skip.test(f);
const cmp = {
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
  "===": (a, b) => a === b,
  "!==": (a, b) => a !== b,
};
const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
export function semantics(r, store, impact = false, context) {
  interfaces(r, store);
  const refs = {
    base: r.base,
    target: r.target,
    source: r.source,
    candidate: r.tree,
  };
  const info = (r.semantic = {
    files: 0,
    parsed: 0,
    skipped: 0,
    skippedFiles: [],
    nonModules: [],
    diagnostics: [],
    legacyPrint: [],
    rules: [],
    impacted: [],
    languages: {},
  });
  if (store.readStats) info.readStats = store.readStats;
  const changed = new Set(
    [...r.targetChanges, ...r.sourceChanges, ...r.changes].filter(supported),
  );
  if (!changed.size && !impact) return;
  const all = [...store.files(r.tree)].filter(supported);
  const js = all.filter((f) => !f.endsWith(".py"));
  const py = all.filter((f) => f.endsWith(".py"));
  const ordered = new Set(changed);
  // Impact analysis also needs unchanged consumers of non-code contracts.
  if (impact) for (const f of all) ordered.add(f);
  else
    for (const [mode, paths] of [
      ["javascript", js],
      ["python", py],
    ]) {
      if (![...changed].some((f) => f.endsWith(".py") === (mode === "python")))
        continue;
      const candidates =
        paths.length > 350
          ? store.read.importers(r.tree, changed, paths, mode)
          : paths;
      for (const f of candidates) if (supported(f)) ordered.add(f);
      if (paths.length > 350) info.importerPrefilter = true;
    }
  // Keep the fast importer shortlist first, then include indirect consumers.
  if (!impact && store.expanded) for (const f of all) ordered.add(f);
  // Formatter suites use source-looking inputs as data. Require a real
  // harness in each relevant snapshot. Keep its executable test modules.
  const harness = new Map();
  function formatterInput(ref, f) {
    if (
      !/(^|\/)tests?\/format\//.test(f) ||
      /\.(test|spec)\.[cm]?[jt]s$/.test(f)
    )
      return false;
    for (
      let dir = path.dirname(f);
      dir !== "." && dir !== "/";
      dir = path.dirname(dir)
    ) {
      for (const name of ["format.test.js", "jsfmt.spec.js"]) {
        const spec = dir + "/" + name;
        if (!store.files(ref).has(spec)) continue;
        const key = ref + ":" + spec;
        if (!harness.has(key))
          harness.set(
            key,
            /\brunFormatTest\s*\(|\brun_spec\s*\(/.test(
              store.read.optional(ref, spec) ?? "",
            ),
          );
        if (harness.get(key)) return true;
      }
    }
    return false;
  }
  const modules = [...ordered].filter((f) => {
    if (!supported(f)) return false;
    if (!/(^|\/)tests?\/format\//.test(f)) return true;
    const present = Object.values(refs).filter((ref) =>
      store.files(ref).has(f),
    );
    if (present.length && present.every((ref) => formatterInput(ref, f))) {
      info.nonModules.push({ file: f, reason: "formatter input" });
      return false;
    }
    return true;
  });
  const index = context?.index;
  // Deep audits expand to the eligible set within the same heap-to-module
  // ratio as scan. A worker's explicit limits always take precedence.
  const connected = new Set();
  const capacity = Math.floor(getHeapStatistics().heap_size_limit / 1048576 * 3000 / 384);
  const selection = context ?? {
    limits: {
      modules: r.mode === "deep" ? Math.min(12000, Math.max(3000, capacity)) : 3000,
      indexBytes: 16e6, indexEdges: 50000, indexFiles: 20000,
    },
  };
  const list = prioritize(
        modules,
        changed,
        store.priorityStore(selection.limits.indexBytes),
        r,
        selection,
        connected,
      );
  info.files = list.length;
  const schedule = r.schedule ?? info.schedule;
  schedule.expanded = !context && list.length > 3000;
  if (modules.length > list.length)
    r.gaps.push(
      "Source analysis limited to " +
        list.length +
        " modules. Changed modules are prioritized.",
    );
  function skipped(file, reason) {
    info.skipped++;
    info.skippedFiles.push({ file, reason });
  }
  const batchSize = context?.limits.pythonBatch ?? 400;
  const blobs = new Map(),
    python = [],
    models = new Map();
  for (const ref of new Set(Object.values(refs))) {
    const map = new Map();
    models.set(ref, map);
    store.preload(ref, list);
    for (const f of list) {
      const e = store.tree(ref).get(f);
      if (!e) continue;
      const lang = f.endsWith(".py")
        ? "python"
        : /\.[cm]?tsx?$/.test(f)
          ? "typescript"
          : "javascript";
      // A symlink blob names a path whose contents can change between revisions.
      const id =
        e.mode === "120000"
          ? ref + ":" + f
          : e.id +
            ":" +
            (/(^|\/)(templates|tests?)\//.test(f)
              ? f
              : /\.d\.[cm]?ts$/.test(f)
                ? "declaration"
                : path.extname(f));
      map.set(f, id);
      if (blobs.has(id)) {
        if (index) index.stats.shared++;
        continue;
      }
      blobs.set(id, null);
      const src = store.read.optional(ref, f);
      const cap = lang === "python" ? 500000 : 4000000;
      if (src === undefined || src.length > cap || (lang === "python" && src.includes("\0"))) {
        skipped(
          f,
          src === undefined
            ? store.read.failure(ref, f) ?? "unavailable"
            : src.length > cap
              ? "size"
              : "binary",
        );
        continue;
      }
      info.languages[lang] = (info.languages[lang] ?? 0) + 1;
      // Model identifiers already distinguish declaration files, syntax
      // variants and test data. Git links resolve in each individual tree.
      const key = index && e.mode !== "120000" ? index.modelKey(id, f) : null;
      const cached = index?.get("model", key);
      if (cached) {
        if (cached.legacyPrintLines?.length)
          info.legacyPrint.push({ file: f, lines: cached.legacyPrintLines });
        blobs.set(id, cached);
        info.parsed++;
        continue;
      }
      if (lang === "python") {
        python.push([id, src, f, key]);
        if (python.length >= batchSize) flushPython();
      }
      else
        try {
          const model = javascript(f, src, impact);
          if (model.diagnostics.length) {
            info.diagnostics.push({ file: f, ref, errors: model.diagnostics });
            // No contract inference from ambiguous recovered bindings.
          } else {
            index?.remember(key, model);
            blobs.set(id, model);
            info.parsed++;
          }
        } catch {
          const template =
            /(^|\/)templates\//.test(f) &&
            /\{%\s*(?:extends|load|block|if|for|autoescape)\b/.test(src);
          const sample =
            /(^|\/)tests?\/[^/]+\/samples\//.test(f) &&
            store.files(ref).has(path.join(path.dirname(f), "_config.js"));
          const translation =
            /(^|\/)tests?\/i18n\/commands\//.test(f) &&
            /\bgettext(_noop)?\(/.test(src);
          if (template || sample || translation) {
            info.nonModules.push({
              file: f,
              ref,
              reason: template
                ? "server template"
                : sample
                  ? "compiler test input"
                  : "translation extraction input",
            });
          } else skipped(f, src.includes("\0") ? "binary" : "syntax");
        }
    }
  }
  // Bound each Python process independently so one timeout cannot discard
  // unrelated modules. Limit the number of batches with the module budget.
  if (python.length) flushPython();
  function flushPython() {
    const batch = python.splice(0);
    const p = spawnSync(
      pythonCommand(),
      [
        "-I",
        "-S",
        "-X",
        "utf8",
        fileURLToPath(new URL("./python_ast.py", import.meta.url)),
        ...(impact ? ["--impact"] : []),
      ],
      {
        input: JSON.stringify(batch.map((x) => x[1])),
        encoding: "utf8",
        timeout: 12000,
        maxBuffer: 20e6,
      },
    );
    if (p.status === 0) {
      const out = JSON.parse(p.stdout);
      for (const [i, v] of out.entries())
        if (v) {
          if (v.legacyPrintLines?.length)
            info.legacyPrint.push({
              file: batch[i][2],
              lines: v.legacyPrintLines,
            });
          index?.remember(batch[i][3], v);
          blobs.set(batch[i][0], v);
          info.parsed++;
        } else skipped(batch[i][2], "syntax");
    } else {
      r.gaps.push(
        "Python AST unavailable. Install Python 3.9+ or check input limits.",
      );
      for (const item of batch) skipped(item[2], "python unavailable");
    }
  }
  if (info.skipped)
    r.gaps.push(
      info.skipped +
        " source versions could not be parsed within analysis limits.",
    );
  const get = (ref, f) => blobs.get(models.get(ref).get(f));
  const edges = new Map();
  function resolve(ref, f, mod) {
    const py = f.endsWith(".py");
    if (!mod.startsWith(".") && !py) return;
    const dir = path.dirname(f);
    let stem;
    if (py) {
      const dots = mod.match(/^\.*/)[0].length;
      stem = path.join(
        dots ? dir : "",
        "../".repeat(Math.max(0, dots - 1)),
        mod.slice(dots).replaceAll(".", "/"),
      );
    } else stem = path.join(dir, mod);
    const paths = py
      ? [stem + ".py", stem + "/__init__.py", path.join(dir, stem + ".py")]
      : [
          stem,
          ...[
            ".ts",
            ".js",
            ".tsx",
            ".jsx",
            ".mjs",
            ".cjs",
            ".mts",
            ".cts",
          ].flatMap((ext) => [
            stem + ext,
            stem + "/index" + ext,
            stem.replace(/\.js$/, "") + ext,
          ]),
        ];
    // Only pytest tests with an explicit local package root. Avoid guessing
    // import origins from a suffix shared by unrelated monorepo packages.
    if(py&&!mod.startsWith(".")&&f.includes("/tests/")){
      const root=f.slice(0,f.lastIndexOf("/tests/"));
      const config=path.join(root,"pyproject.toml");
      if(store.tree(ref).get(config)?.mode==="100644"){
        const section=store.read.optional(ref,config)?.split(/^\[tool\.pytest\.ini_options\]\s*$/m)[1]?.split(/^\[/m)[0];
        if(/^pythonpath\s*=\s*\[\s*["']\.["']\s*\]\s*$/m.test(section??"")&&get(ref,path.join(root,mod.split(".")[0],"__init__.py"))){
          const local=paths.slice(0,2).map(x=>path.join(root,x)).filter(x=>get(ref,x));
          if(local.length)return local.length===1?local[0]:undefined;
        }
      }
    }
    return paths.find((x) => get(ref, x));
  }
  function link(ref, f, name, depth = 0) {
    const m = get(ref, f);
    if (!m || depth > 8) return;
    const [head, ...rest] = name.split(".");
    const binding = own(m.bindings, head) ?? own(m.forward, head);
    if (binding) {
      const to = resolve(ref, f, binding[0]);
      if (!to) return;
      const key = binding[1] === "*" ? rest.shift() : binding[1];
      if (!key) return;
      if (ref === r.tree)
        edges.set(JSON.stringify([f, to]), { from: f, to, kind: "import" });
      const dest = get(ref, to);
      if (
        own(dest.forward, key) ||
        (own(dest.bindings, key) && own(dest.exports, key))
      )
        return link(ref, to, [key, ...rest].join("."), depth + 1);
      const local = own(dest.exports, key);
      if (!local) return;
      return { file: to, key: [local, ...rest].join("."), model: dest };
    }
    return { file: f, key: name, model: m };
  }
  const statesFor = (fn) =>
    Object.fromEntries(Object.entries(refs).map(([k, v]) => [k, fn(v)]));
  const seen = new Set();
  function report(rule, file, line, message, states, extra) {
    if (states.candidate !== "fail" || states.target === "fail") return;
    const id = JSON.stringify([rule, file, line, message]);
    if (seen.has(id)) return;
    seen.add(id);
    const origin =
      states.target === "pass" && states.source === "pass"
        ? "combined-only"
        : states.source === "fail"
          ? "incoming"
          : (states.target === "not-required" && states.source === "pass") ||
              (states.source === "not-required" && states.target === "pass")
            ? "new-consumer"
            : "unverified";
    r.findings.push({
      rule,
      file,
      line,
      message,
      states,
      origin,
      level: "review",
      confidence: origin === "combined-only" ? "high" : "medium",
      ...extra,
    });
  }
  let pagination;
  for (const f of list) {
    const model = get(r.tree, f);
    if (!model) continue;
    if (model.routes?.length && changed.has(f))
      checkRoutes(
        r,
        f,
        statesFor((ref) => get(ref, f)),
      );
    for (const [mod] of Object.values(model.bindings).concat(
      Object.values(model.forward),
    )) {
      const to = resolve(r.tree, f, mod);
      if (to)
        edges.set(JSON.stringify([f, to]), { from: f, to, kind: "import" });
    }
    const groups = new Map();
    for (const call of model.calls) {
      const key = JSON.stringify([
        call.name,
        call.member,
        call.argc,
        call.keywords,
      ]);
      if (groups.has(key) && groups.get(key).argc <= call.argc) continue;
      groups.set(key, call);
    }
    for (const call of groups.values()) {
      const now = link(r.tree, f, call.name);
      if (!now || !own(now.model.defs, now.key) || now.file === f) continue;
      const def = now.model.defs[now.key];
      const field = call.member !== null;
      const issue = mismatch(def, call);
      if (field ? !def.keys || def.keys.includes(call.member) : !issue) {
        // Preserve successful literal return-field checks for the impact gate.
        if (impact && field && def.keys?.includes(call.member) &&
            (changed.has(f) || changed.has(now.file)))
          (info.verifiedFields ??= []).push({
            file: f, line: call.line, provider: now.file, field: call.member,
          });
        continue;
      }
      const states = statesFor((ref) => {
        const item = link(ref, f, call.name),
          c = get(ref, f);
        if (!c) return "absent";
        const candidates = c.calls.filter(
          (u) => u.name === call.name && u.member === call.member,
        );
        if (!candidates.length) return "unused";
        const d = item && own(item.model.defs, item.key);
        if (!d || (field && !d.keys)) return "unknown";
        return (
          field
            ? d.keys.includes(call.member)
            : candidates.every((u) => !mismatch(d, u))
        )
          ? "pass"
          : "fail";
      });
      if (states.target !== "pass" && states.source !== "pass") continue;
      // A newly introduced consumer had no requirement on the earlier branch.
      for (const k of ["base", "target", "source"])
        if (["absent", "unused"].includes(states[k]))
          states[k] = "not-required";
      const msg = field
        ? call.name +
          " returns no " +
          call.member +
          " field. Check the consumer against " +
          now.file
        : def.signature
          ? call.name + " · " + issue + ". Check " + now.file
          : call.name +
            " requires " +
            def.required +
            " arguments but this call supplies " +
            call.argc +
            ". Check " +
            now.file;
      report(
        field
          ? "return-field"
          : def.signature && (call.keywords.length || issue.includes("keyword"))
            ? "call-keyword"
            : "call-arity",
        f,
        call.line,
        msg,
        states,
        {
          producer: now.file,
          producerLine: def.line,
          remedy: field
            ? "Align the response property or retain an explicit compatibility alias."
            : "Update the caller or preserve the previous default.",
        },
      );
    }
    for (const current of model.rules) {
      const { terms, ...rule } = current;
      const { left, right, op } = rule;
      function operand(ref, snapshot, side) {
        const name = snapshot[side];
        const term = snapshot.terms?.[side];
        if (!term) {
          if (name.endsWith("(?)")) return;
          const l = link(ref, f, name);
          const value = l && own(l.model.values, l.key);
          if (value !== undefined || !l || !own(l.model.constants, l.key))
            return value;
        }
        return numericValue(term ?? { name }, f,
          (file, key) => link(ref, file, key), (file) => get(ref, file));
      }
      const states = statesFor((ref) => {
        const snapshot = ref === r.tree ? current : get(ref, f)?.rules.find(
          (u) => u.left === left && u.right === right && u.op === op && u.kind === rule.kind,
        );
        if (!snapshot) return "unknown";
        const a = operand(ref, snapshot, "left"),
          b = operand(ref, snapshot, "right");
        if (
          a === undefined ||
          typeof a !== typeof b ||
          (!["===", "!=="].includes(op) && typeof a !== "number")
        )
          return "unknown";
        return cmp[op](a, b) ? "pass" : "fail";
      });
      let paired;
      if (states.candidate === "unknown" && rule.kind === "guard" && op === "<=" &&
          left.endsWith(".pageSize") && right.endsWith(".maxPageSize") &&
          r.discovery?.suggestions.length) {
        pagination ??= paginationConsumer(Object.values(refs), store) ?? false;
        paired = paginationGuard(pagination, r.discovery.suggestions, f, rule, refs, store.read);
        if (paired) Object.assign(states, paired);
      }
      const text = left + " " + op + " " + right;
      if (info.rules.length < 200) {
        const tested=Object.values(states).every(s=>s==="unknown")&&guardCases(store,refs,f,rule);
        if(tested){
          info.rules.push({file:f,...rule,staticStates:{...states},guardCases:tested,
            states:statesFor(()=>"pass")});
        }else info.rules.push({ file: f, ...rule, states });
        if (r.properties && ["<=", ">="].includes(op)) {
          const [a, b] = op === "<=" ? ["left", "right"] : ["right", "left"];
          property(
            r,
            f + ":" + rule.line + " " + text,
            "lte",
            operand(r.tree, current, a),
            operand(r.tree, current, b),
          );
        }
      } else if (schedule)
        schedule.omittedRules = (schedule.omittedRules ?? 0) + 1;
      if (!paired && (states.target === "pass" || states.source === "pass"))
        report(
          "source-constraint",
          f,
          rule.line,
          text + " violated by the combined constants",
          states,
          {
            remedy:
              "Confirm units and reconcile the values with the guard or test.",
          },
        );
    }
  }
  if (schedule) {
    schedule.ignoredScripts = [...store.files(r.tree)].filter(
      (f) => code.test(f) && skip.test(f),
    ).length;
    schedule.omittedSkipDetails = info.skipped - info.skippedFiles.length;
    if (schedule.omittedRules)
      r.gaps.push(
        "Source rule display limited to 200. See schedule for the omitted count.",
      );
  }
  const impacted = new Set(changed);
  const rev = new Map();
  for (const e of edges.values()) {
    if (!rev.has(e.to)) rev.set(e.to, []);
    rev.get(e.to).push(e.from);
  }
  for (const f of impacted) for (const c of rev.get(f) ?? []) impacted.add(c);
  info.impacted = [...impacted].filter((f) => !changed.has(f));
  const keys = new Set(r.edges.map((e) => JSON.stringify([e.from, e.to])));
  for (const [key, e] of edges)
    if (impacted.has(e.to) && !keys.has(key)) r.edges.push(e);
  if (impact) impactGraph(r, store, list, get, refs);
  const snapshots = [...models.keys()];
  if (store.expanded || impact) info.moduleCoverage = moduleCoverage(r, modules, changed, connected, file =>
    snapshots.every(ref => !store.files(ref).has(file) || !!get(ref, file))
  );
}

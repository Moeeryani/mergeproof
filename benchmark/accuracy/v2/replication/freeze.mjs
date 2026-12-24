// No detector imports. Only read committed JSON and evaluate authored contracts.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { build, local, read, sha } from "./common.mjs";

const rows = [];
const used = new Set(read("../rc4/candidate.jsonl").trim().split("\n").map(s => JSON.parse(s).tree));
for (const group of ["inventory", "scoped", "shared", "cap"])
  for (const split of [false, true])
    for (const same of group === "cap" ? [false] : [false, true])
      for (const delta of [-7, 0, 3, 8]) {
        const i = rows.length;
        const bound = 307 + (i * 47) % 571;
        const inventory = group === "inventory";
        const [x, y, key] = inventory ? ["quantity", "stock", "sku"] : ["pageSize", "maxPageSize", "service"];
        const a = "client/batch.json", b = (split ? "store" : "client") + "/threshold.json";
        const left = n => ({ [a]: { [key]: "AX-" + i, [x]: n } });
        const right = n => ({ [b]: { [key]: same ? "AX-" + i : "BZ-" + i, [y]: n } });
        const base = { ...left(bound - 9), ...right(bound + 11) };
        if (!inventory) {
          const guard = group === "scoped" ? "q.service === p.service && " : "";
          const body = group === "cap" ? "export default Math.min(q.pageSize, p.maxPageSize);"
            : 'if (' + guard + 'q.pageSize > p.maxPageSize) throw Error("oversize");';
          base["adapter.mjs"] = 'import q from "./' + a + '" with { type: "json" };\n' +
            'import p from "./' + b + '" with { type: "json" };\n' + body + "\n";
        }
        const input = { base, source: left(bound + delta), target: right(bound) };
        const { f, refs } = build(input);
        try {
          assert(!used.has(refs.tree));
          used.add(refs.tree);
          const truth = Object.values(refs).map(ref => {
            const get = path => JSON.parse(f.git("show", ref + ":" + path));
            const request = get(a), provider = get(b);
            const applies = group === "shared" || request[key] === provider[key];
            const available = provider[y] - request[x];
            assert(Number.isSafeInteger(available));
            if (group === "cap") return { failed: false, delivered: Math.min(request[x], provider[y]) };
            return { failed: applies && available < 0 };
          });
          assert(truth.slice(0, 3).every(v => !v.failed));
          rows.push({ id: sha(JSON.stringify(input)), input, refs, group, truth,
            left: { file: a, pointer: "/" + x }, right: { file: b, pointer: "/" + y } });
        } finally { f.close(); }
      }
assert.equal(rows.length, 56);
writeFileSync(local("cases.jsonl"), rows.map(r => JSON.stringify(r)).join("\n") + "\n", { flag: "wx" });

// Expected labels are fixed before auditing. Each entry spans both directions.
const offsets = [-1, 0, 1, 2];
const ordered = [false, false, true, true];
const independent = [false, false, false, false];
const discounted = [false, false, false, true];
const domains = [
  ["quantity", "stock", "sku"],
  ["pageSize", "maxPageSize", "service"],
];

export function* cases() {
  for (const [i, offset] of offsets.entries()) {
    for (const [left, right, key] of domains) {
      for (const split of [false, true]) {
        for (const linked of [false, true]) {
          const a = "client/request.json";
          const b = (split ? "server" : "client") + "/capacity.json";
          const request = (n) => ({ [a]: { [key]: "alpha", [left]: n } });
          const capacity = (n) => ({
            [b]: { [key]: linked ? "alpha" : "beta", [right]: n },
          });
          yield {
            domain: key,
            layout: split ? "split" : "shared",
            relation: linked ? "linked" : "independent",
            offset,
            expected: (linked ? ordered : independent)[i],
            base: { ...request(12), ...capacity(48) },
            edits: [request(24 + offset), capacity(24)],
            endpoints: [a, left, b, right, key],
          };
        }
      }
    }
    for (const relation of ["direct", "getter", "discount"]) {
      const direct = relation === "direct";
      const adjust = relation === "discount";
      const request = (n) => ({ "batch.js": `export const size = ${n};\n` });
      const capacity = (n) => ({ "pool.js": `export const slots = ${n};\n` });
      yield {
        domain: "js",
        relation,
        offset,
        expected: (adjust ? discounted : ordered)[i],
        base: {
          ...request(12),
          ...capacity(48),
          "check.js": [
            'import { size } from "./batch.js";',
            'import { slots } from "./pool.js";',
            direct ? "" : "const read = () => size" + (adjust ? " - 1" : "") + ";",
            `if (${direct ? "size" : "read()"} > slots) throw Error();\n`,
          ].join("\n"),
        },
        edits: [request(24 + offset), capacity(24)],
      };
    }
  }
}

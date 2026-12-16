import { repo } from "../benchmark/fixtures.mjs";
const f = repo();
f.branches(
  {
    ".mergeproof.json": {
      rules: [
        {
          id: "checkout-limit",
          op: "lte",
          left: { file: "cart.json", pointer: "/price" },
          right: { file: "bank.json", pointer: "/limit" },
        },
      ],
    },
    "checkout.ts":
      'import {charge} from "./cart";import {limit} from "./bank";\nif(charge>limit)throw Error()',
    "cart.ts": "export const charge=100",
    "bank.ts": "export const limit=108",
    "cart.json": { price: 100 },
    "bank.json": { limit: 108 },
  },
  { "cart.json": { price: 106 }, "cart.ts": "export const charge=106" },
  { "bank.json": { limit: 102 }, "bank.ts": "export const limit=102" },
);
f.git("switch", "feature");
console.log(f.cwd);

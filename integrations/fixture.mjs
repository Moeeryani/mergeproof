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
    "cart.json": { price: 100 },
    "bank.json": { limit: 108 },
  },
  { "cart.json": { price: 106 } },
  { "bank.json": { limit: 102 } },
);
f.git("switch", "feature");
console.log(f.cwd);

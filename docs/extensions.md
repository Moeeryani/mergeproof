# Extending MergeProof

## Check a business rule in a trusted Node process

The ESM entry point accepts synchronous checks. A check receives only its selected values from each committed snapshot. Never load executable plugins from the project under review. A trusted embedding process must supply the functions. They run with the permissions of that process.

```js
import { audit } from "@moeeryani/mergeproof"
const result = audit("feature", "main", {
  deep: true,
  checks: [{
    id: "credit",
    inputs: ["subtotal", "shipping", "credit"].map(name => ({
      file: name + ".json", pointer: "/cents"
    })),
    test: ([price, shipping, credit]) =>
      [price, shipping, credit, price + shipping].every(Number.isSafeInteger)
      && price + shipping <= credit
  }]
})
console.log(result.probes)
```

Provide up to 100 uniquely named checks with 1–50 JSON or YAML inputs each. Use JSON pointers. A passing target followed by a failing or missing candidate blocks the recommendation. An exception or non-boolean result leaves the check unresolved. Do not use asynchronous callbacks.

## Generate a standalone test

For a committed target policy containing only integer lte comparisons against JSON files, choose an unused output filename.

```sh
mergeproof audit HEAD origin/main --contract-test /tmp/test_checkout.py
mergeproof audit HEAD origin/main --contract-test /tmp/checkout.test.mjs
```

Review the generated code. From the combined project's root, run either `python3 -m pytest /tmp/test_checkout.py` or `node --test /tmp/checkout.test.mjs`. These tests read Git blobs at HEAD. Verify failure on the committed broken combination and success on the committed repair. They support simple JSON pointers, integer values within JavaScript's safe range and repository-relative JSON files. Record selectors, YAML and custom callbacks are excluded. The audit still returns its normal exit code when writing the file.

## Framework checks

Deep mode compares literal registrations on one file-local Express, Flask or FastAPI router. It normalizes parameter names, preserves HTTP methods and checks whether both branches added a handler for the same route. Confirm middleware ordering and deliberate chaining. Mount prefixes across files, dynamic paths, factories and custom decorators require review. Django checks also flag missing numbered same-app migration parents when the label is unambiguous.

Read semantic.skippedFiles for up to 40 skipped source versions with reasons. The analyzer examines up to 3,000 relevant modules, 4,000,000 characters per JavaScript/TypeScript file and 500,000 per Python file. Use a Python interpreter compatible with the project's syntax.

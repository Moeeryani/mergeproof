# Declare a cross-file rule

Copy the three files from [checkout](../examples/checkout/) to the root of a disposable repository, including the hidden policy. Commit them on main before creating feature. On feature lower the limit to 102. On main raise the charge to 106. Commit each separately. Run `mergeproof audit feature main --json` and inspect `probes`.

```json
{"rules":[{"id":"checkout","op":"lte","left":{"file":"consumer.json","pointer":"/charge"},"right":{"file":"provider.json","pointer":"/limit"}}]}
```

Use 1–200 unique rule IDs in .mergeproof.json. File paths are repository-relative JSON or YAML files with forward slashes. Pointers use JSON Pointer syntax. An empty pointer selects the document, /items/0 selects the first element, ~1 escapes a slash and ~0 escapes a tilde.

| Operator | Passing condition |
| --- | --- |
| equal | Deep equality |
| different | Deep inequality |
| lte | Both numbers finite and left ≤ right |
| contains | Left array includes the right value |
| subset | Each left array element occurs in the right array |

A missing file or field fails the probe, including for different. JSON null is a present value. Use safely representable numbers. Compare values in the same units.

Only the target policy is enforced. A policy change requires separate review. A pre-existing target failure is flagged for review. A passing target followed by a failing candidate blocks. Check source status to distinguish an incoming regression from a failure unique to the combination.

For arrays of records the optional endpoint field `selectors` identifies a unique element at a zero-based pointer segment. For example, `{"file":"products.yml","pointer":"/items/0/max","selectors":[{"at":1,"field":"sku","value":"XL"}]}` selects the item whose SKU is XL even if its position changes. Allowed fields are id, sku, key and code. Missing or ambiguous matches fail the probe.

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

For the five operators above, a missing file or field fails the probe, including for different. JSON null is a present value. Use safely representable numbers. Compare values in the same units.

Only the target policy is enforced. A policy change requires separate review. A pre-existing target failure is flagged for review. A passing target followed by a failing candidate blocks. Check source status to distinguish an incoming regression from a failure unique to the combination.

For arrays of records the optional endpoint field `selectors` identifies a unique element at a zero-based pointer segment. For example, `{"file":"products.yml","pointer":"/items/0/max","selectors":[{"at":1,"field":"sku","value":"XL"}]}` selects the item whose SKU is XL even if its position changes. Allowed fields are id, sku, key and code. Missing or ambiguous matches fail the probe.

## Business rules in 0.4.0-alpha.2

Use the same two endpoints for records and scalars. Field names in the middle column enable automatic suggestions with `--discover` or `--deep`. A declared policy can point to any field names. Inspect ownership, units, rounding and record identity before approving a suggestion. Matching names in different services can be unrelated.

| Operator | Suggested left → right | Condition |
| --- | --- | --- |
| `rangeSubset` | offeredRange → acceptedRange | Every offered integer is accepted. Each endpoint is a closed interval like `{"min":3,"max":9}`. |
| `overlaps` | clientRange → serverRange | Two closed integer intervals share at least one value. Touching endpoints count. |
| `dateLte` | startDate → endDate | Both are valid calendar dates formatted YYYY-MM-DD and the first is no later than the second. Timestamps are unsupported. |
| `transition` | transition → allowedTransitions | A change such as `{"from":"open","to":"paid"}` is listed in a map such as `{"open":["paid"]}`. |
| `authorized` | accessRequest → permissions | An exact pair such as `{"role":"staff","action":"edit"}` is granted by a map such as `{"staff":["read","edit"]}`. No inheritance or wildcards. |
| `implies` | featureEnabled → featureAvailable | Both are booleans. Enabling the feature requires availability. |
| `requiredIf` | valueRequired → configuredValue | A true flag requires a present, non-null value. Zero, false and empty strings count. A false flag permits null or an absent right endpoint. |
| `defaultFor` | defaultValue → valueSchema | The schema requires `type` (string, integer, number or boolean) and boolean `nullable`. Null passes only with nullable true. Other values must match the type, optional numeric min/max and optional enum. |
| `quantityLte` | requestedQuantity → quantityLimit | Compare nonnegative integer quantities after exact conversion within one dimension. Each side has value and unit, e.g. `{"value":500,"unit":"g"}`. Supported groups are mg/g/kg, mm/cm/m/km and ms/s/min/h. |
| `totalLte` | order → paymentPolicy | The rounded order total fits the provider limit in the same currency. See below. |

Use safe integers for integer inputs. For these operators invalid shapes or incompatible dimensions fail the predicate. Only the fields documented here are evaluated. A failure may indicate an unsupported representation. These checks compare data and selected source constants. They cannot verify an application's authorization enforcement or infer an arbitrary pricing algorithm.

### Payment example

Commit this policy on the target with the original documents before branching.

```json
{"rules":[{"id":"order-cap","op":"totalLte","left":{"file":"cart.json","pointer":"/order"},"right":{"file":"provider.json","pointer":"/paymentPolicy"}}]}
```

In cart.json, start with `{"order":{"unitPriceMinor":25,"quantity":1,"currency":"USD","taxBps":1000}}`. In provider.json, start with `{"paymentPolicy":{"limitMinor":55,"currency":"USD","rounding":"half-even"}}`. On the target increase quantity to 2. On the source lower limitMinor to 54. Each parent passes. Together the order costs 55 minor units and exceeds 54. A limit of 55 is the passing boundary.

Price, quantity, limit and basis points must be nonnegative safe integers. Optional discountBps and taxBps default to zero. The discount cannot exceed 10,000 basis points. Multiply unitPriceMinor by quantity, apply the discount and then tax using exact integer fractions. Round once to a whole minor unit using down, up, half-up or half-even. Both currency strings must match and contain exactly three uppercase ASCII letters. No exchange rates, currency registry, per-line rounding or fees are assumed.

### Counterexamples

```sh
node skills/mergeproof/scripts/cli.mjs demo --counterexamples --evidence --output demo.json
node skills/mergeproof/scripts/cli.mjs audit feature main --counterexamples --evidence --output audit.json
```

The CLI flag and API option `counterexamples: true` enable discovery and include **private numeric values** in JSON, terminal and HTML output. Omit the option to keep these values out of the property report. The normal verdict and exit policy still apply. No optional libraries run during an audit.

Each `properties` entry names the rule, offered interval, accepted interval and a witness. A witness belongs to the offered interval and falls outside the accepted one. Null means containment for that specific model. An empty list means no supported models were extracted. For multiple merge bases inspect each entry in `baseReports`.

- For `rangeSubset`, offering 3–9 against 0–5 gives 6. Both ends are inclusive.
- For integer `lte` and resolved ≤ or ≥ guards, the offered interval is the single observed integer. The accepted interval starts at the smallest safe integer.
- For `quantityLte` and `totalLte`, vary the requested value in its original unit or the order quantity from zero to the observed request. Hold other fields fixed. Binary search finds the first rejected quantity if one exists. The accepted interval is capped at the request. Invalid inputs and incompatible units or currencies have no numeric model.

Other operators still report snapshot states. A generated input demonstrates a constraint violation within the model. Check it against the real application before making a release decision.

### Optional property checks

From a trusted checkout install fast-check 4 locally with `npm install --no-save --package-lock=false --ignore-scripts fast-check@4`. For Python use a dedicated virtual environment containing hypothesis and z3-solver. Activate it so the Python command resolves to that environment. Each adapter loads only its own optional dependency.

```sh
node skills/mergeproof/scripts/properties.mjs fast-check demo.json
node skills/mergeproof/scripts/properties.mjs hypothesis demo.json
node skills/mergeproof/scripts/properties.mjs z3 demo.json
```

The adapters search the reported domains again, ignoring the original witness. Z3 solves integer inequalities. Hypothesis and fast-check exercise boundaries and generated integers. The wrapper checks returned witnesses and verifies containment when none is found. This validates the interval search only. Extraction and conversion to intervals are shared. The adapters accept 1–200 properties across all bases. Python runs have a 60-second deadline. Exit 1 means a counterexample was found (expected for the demo), 0 means all included properties hold and 3 indicates a dependency, input or verification error. These exits are separate from audit verdicts.

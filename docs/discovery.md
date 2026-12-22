# Discover business rules from Git

Run `npm run demo:discover` in this checkout, or compare two existing branches in a full clone.

```sh
mergeproof audit feature main --discover --suggest candidates.json --html evidence.html --output audit.json
```

Deep mode includes discovery. Standard audits opt in with `--discover` or `--suggest`. The CLI reads committed data only. No model, network request or project execution is needed.

## Read the evidence

Suppose the common ancestor charges 100 against a limit of 108. The target increases the charge to 106. The source reduces the limit to 102. The discovery engine proposes `cart.json#/charge ≤ payment.json#/limit`. The base and parents pass. The candidate fails, so the report labels it **combined-only**. Someone who knows the business must confirm the amounts use the same currency, time period and customer.

| Status | Interpretation |
|---|---|
| combined-only | Both parents satisfy the inferred rule. Their combination violates it. |
| incoming | The incoming branch already violates the inferred rule. |
| consistent | The observed values changed and the candidate still satisfies the comparison. |

See `discovery.suggestions` in JSON for the exact endpoints, operator, stable ID, reason and four states. Inferred rules alone produce REVIEW. Structured findings include paths and pointers, without dumping configuration values. Report paths can still reveal sensitive information.

## How proposals are chosen

- Check ordered bounds and defaults in JSON records, including arrays of storefront settings. Check scalar defaults against lists of choices.
- Look for [structured business rules](contracts.md#business-rules-in-040-alpha2) such as an order and payment policy, a transition and its allowed destinations, or two integer ranges. Add `--counterexamples` to include numeric witnesses for supported comparisons. Keep these reports private.
- Match named business roles such as charge and limit, quantity and stock, required fields and fields, or currency and supported currencies. The [role list](../skills/mergeproof/scripts/discover.mjs) is finite. Similar names can belong to unrelated services.
- Compare package.json fields against adjacent npm lockfiles, including nested projects. An intentional dependency difference may warrant an exception.
- Learn equality across differently named scalar fields when a shared value occurs in two distinct scanned files, the relationship changes in the proposed result and at least three distinct matching values occur along the base and up to eight earlier first-parent commits. The evidence array records their commit IDs. This is correlation. Validate it against project requirements.

Every proposed relation must hold in the base and target. A previously broken constraint, a new field without a baseline or an arbitrary application formula can escape discovery. The engine accepts JSON and strict YAML. Records with a unique id, sku, key or code keep their identity after a reorder. Other records use positional pointers. Changed or duplicated identifiers can invalidate the lookup. Exported selectors include the identifier value. Treat reports and drafts as private.

## Product identity and suppressions

For a quantity and stock in different files, discovery skips the inferred comparison when their sibling `sku` values identify different products in all four snapshots. Each SKU must stay unchanged and both amounts must remain numeric. The check uses exact lowercase field names and nonempty ASCII tokens of up to 128 characters, starting with a letter or digit, containing at least one letter and otherwise allowing dots, underscores, colons and hyphens. Case-only differences, numeric identifiers and ambiguous or missing values preserve the comparison. Declare an explicit rule for substitutions or shared inventory across SKUs. Declared rules still run.

A client can use another service's page limit. Different `service` names cannot establish independence. Unverified routes are reported as coverage gaps on a mismatch. Check whether the API rejects oversized requests or caps successful responses.

For cross-file quantity/stock and pageSize/maxPageSize suggestions, sibling `sku` and `service` values respectively now contribute to the suggestion ID and warning fingerprint. Short strings and safe integers keep their previous fingerprints. Longer strings and structured identifiers now use a digest with sorted object keys and ordered arrays. These identifiers never exclude a product comparison. Identifiers beyond the traversal budget (16 levels or 1,024 values) or containing numbers outside the safe integer range use the entire document for identity. Even a formatting edit can then invalidate a suppression. Review old suppressions after upgrading and recheck relationships when identifiers are absent. Existing explicit rule IDs remain valid.

## Approve one rule

Inspect the evidence and reproduce the failure. Pick only the relevant entries from candidates.json, add them to the existing target [policy](contracts.md) with unique IDs, review that change and repeat the audit. Suggestions never modify the active policy. An empty suggestions list means there is nothing to promote. The export caps at 200 rules with suspected violations first.

## RC.3 relationship checks

For a cross-file pagination comparison, an explicit sibling `targetService` on the request may identify its provider. RC.3 requires a unique matching `service` with a numeric `maxPageSize` among the indexed base records. The destination and the provider must persist across all four snapshots. In that case an unrelated, distinctly named provider can be excluded. Missing destinations, ambiguous records and different caller and provider names alone cannot establish independence. An inferred inequality still needs confirmation of how the API handles the request.

RC.4 also recognizes an explicit request `targetAddress` with a literal lower-case DNS label and port, for example `catalog:8080`. The provider needs a unique stable `service`, matching integer `servicePort` and a numeric maximum. The label must begin with a letter and the port must be 1–65535 without leading zeros. No DNS or network lookup runs. If both destination fields exist they must agree. A missing, ambiguous or changing target, URL or port mismatch cannot exclude another provider. These are conventions for data already represented in this form. MergeProof does not convert deployment manifests or infer a specific endpoint from a hostname.

When the only indexed maximum and a request belong to different stable, top-level service records, RC.4 checks for an explicit destination or possible JavaScript or TypeScript consumers of the pagination documents. Without that evidence, a numeric mismatch remains in discovery with `unverified: true` and a coverage gap. The evidence verdict is INCOMPLETE unless stronger evidence blocks the merge. No warning, automatic rule export or counterexample is generated for that tentative relationship. A passing numerical comparison alone does not verify the route. Nested, changing, case-ambiguous and multiple-provider data retain conservative suggestions. The consumer check is a bounded search for import paths. Indirect callers and external services can remain unknown. Check the route and rejection behavior and declare a policy for known hard limits. Review affected suppressions when addresses or ports change.

One narrow exception applies when the sole application module exports the capped value. In all four trees the same unchanged JS or MJS file must import the exact two JSON files by relative default import and directly export `Math.min(request.pageSize, provider.maxPageSize)` in either argument order. A named exported constant or default export works. This assumes normal JSON imports, standard Math, stable service metadata and no external consumer of the raw values. The check allows up to 256 regular files, only Markdown and JSON alongside the module, and at most 8,192 code units of source. A second module, another statement, changed code, a different bound or ambiguous input keeps the suggestion eligible. A declared constraint still applies.

For cross-file `charge` and `limit` pairs, distinct known dimensions of stable `chargeUnit` and `limitUnit` can exclude a suggestion. Recognized groups cover money, counts, length, time, mass and volume. Symbols are case-sensitive. For example, `kg` and `s` have different dimensions. `cm` and `m` stay eligible. No value conversion is attempted. Both fields must be numeric throughout. Generic unit names and free text cannot disprove a relationship. These checks assume the metadata describes the actual consumer. Declare shared limits or exceptions explicitly. Target policy checks take precedence.

Route and unit changes can invalidate previous warning suppressions. Pagination diagnostics now call out the difference between rejecting and capping a request. Recheck old fingerprints before reusing them.

## RC.5 pagination evidence

A request may bind an entire `targetAddress` placeholder through its own committed `environment` map. For example, `{"service":"web","pageSize":12,"targetAddress":"${SEARCH}","environment":{"SEARCH":"http://index:${PORT}","PORT":"9000"}}` selects the provider with `service: index` and integer `servicePort: 9000`. Only an optional lower-case HTTP(S) prefix, a literal service name and an explicit port are supported. The port may reference a string of decimal digits in the same map. Use upper-case variable names. Paths, defaults, recursion, ambient variables and network lookups are unsupported. This convention assumes the committed values are authoritative. The checker does not load Compose files or inspect deployment overrides.

The map and address must stay fixed across all four snapshots. A possible JS/TS importer, an unresolved binding, a changed caller, or contradictory destination fields keep the ordinary comparison. The same uniqueness and indexing limits apply as for literal addresses. The map contributes a digest to suggestion identity. Changes can invalidate a suppression even for an unrelated variable.

A standalone JS or MJS consumer may import the two JSON records and throw only when `request.service === provider.service && request.pageSize > provider.maxPageSize`. The same standalone module limits apply as for a direct cap. With distinct stable identifiers and no explicit routing or provider port, that conditional cannot reject this pair. Extra statements, other consumers, loose equality or unstable identities prevent this inference. Neither check overrides a declared hard rule. Unknown external callers are outside this proof. Without evidence, a cross-service mismatch still needs manual confirmation.

## RC.6 pagination checks

The same standalone consumer restriction also covers a direct conditional export such as `export default q.pageSize > p.maxPageSize ? p.maxPageSize : q.pageSize` and an exact assignment before export.

```js
import q from "./request.json" with { type: "json" };
import p from "./capacity.json" with { type: "json" };
let n = q.pageSize;
if (n > p.maxPageSize) n = p.maxPageSize;
export default n;
```

Both uses of the maximum must come from the same imported provider. The only mutable value is the local copy. An extra statement, different export, changed module, another consumer in the tree or contradictory route keeps the pair eligible. The service guard also accepts strict comparison in reverse order. These checks assume the standalone consumer is authoritative. They cannot verify an external caller or general middleware.

Before using a destination to exclude another provider, discovery now checks all four snapshots for competing definitions, including added files and nested records. It compares names without case to detect collisions. This additional check supports up to 256 eligible data files per snapshot, excluding npm manifests and locks, 32,768 fields and depth 12. A nonregular input, unreadable document, exceeded budget or possible JS/TS importer prevents the exclusion. This can restore a REVIEW and a strict policy can escalate it. New records outside the base index do not acquire independent inferred rules from this check. Declare a hard policy for known obligations.

## RC.7 pagination checks

A standalone caller can also import both records through one unchanged JS or MJS file. For example, this file can supply two named bindings.

```js
export { default as client } from "./request.json" with { type: "json" };
export { default as api } from "./capacity.json" with { type: "json" };
```

The only caller can then use the same exact service check or cap as above.

```js
import { client as q, api as p } from "./config.mjs";
if (q.service === p.service && q.pageSize > p.maxPageSize) throw Error();
```

Both modules must be identical across all four snapshots. Each has an 8,192-character limit. Only canonical relative imports, exactly two named re-exports of JSON defaults, one import and the previously supported guard or cap forms qualify. The tree may contain at most 256 regular files, with only JSON and Markdown alongside the two modules. Dynamic paths, extra code and additional callers prevent this exclusion. The check assumes the caller is authoritative and inspects Git data without executing it.

For an unconditional oversize rejection, the impact scan can verify the same guard against the exact numeric operands of an existing discovery comparison in all four snapshots. The original advisory remains the single finding. A bare file name in JS, TS, Python or PHP can now prevent a routing exclusion even when a different target is declared. Text matches include comments and can restore a REVIEW or a policy block. Constructed paths and callers outside Git can escape this search. Check the deployed consumer, route and effective limit, and retain INCOMPLETE when a cross-service relationship cannot be verified.

## Limits

Discovery prioritizes changed files among up to 5,000 eligible base documents. Manifest matching focuses on touched package directories. Independently added or edited records can trigger an advisory identifier collision within the same directory. This pairwise check covers up to 3,000 documents and reports up to 500 cross-branch pairs. Name uniqueness is a project-specific assumption. JSON decoding accepts a single leading UTF-8 byte order mark. It cannot prove project-wide uniqueness. The import scan searches the Git tree for potentially affected consumers and loads up to 10,000 relevant scripts. It excludes build products, fixture directories, the policy, TS configs and API roots. Individual walks stop at depth 12 or 8,192 entries. Role buckets keep 80 fields, the historical scan considers 256 seed pairs from up to 15,000 distinct values and the comparison budget is 5,000 signatures. Check skipped counts and gaps. Static TypeScript checks use a pattern for direct named declarations and relative consumers. Reexports, aliases and generated code need compiler validation. OpenAPI supports local JSON and YAML references under repository paths. Remote references and YAML aliases are excluded.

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

## Approve one rule

Inspect the evidence and reproduce the failure. Pick only the relevant entries from candidates.json, add them to the existing target [policy](contracts.md) with unique IDs, review that change and repeat the audit. Suggestions never modify the active policy. An empty suggestions list means there is nothing to promote. The export caps at 200 rules with suspected violations first.

## Limits

Discovery prioritizes changed files among up to 5,000 eligible base documents. Manifest matching focuses on touched package directories. Independently added or edited records can trigger an advisory identifier collision within the same directory. This pairwise check covers up to 3,000 documents and reports up to 500 cross-branch pairs. Name uniqueness is a project-specific assumption. JSON decoding accepts a single leading UTF-8 byte order mark. It cannot prove project-wide uniqueness. The import scan searches the Git tree for potentially affected consumers and loads up to 10,000 relevant scripts. It excludes build products, fixture directories, the policy, TS configs and API roots. Individual walks stop at depth 12 or 4,000 entries. Role buckets keep 80 fields, the historical scan considers 256 seed pairs from up to 15,000 distinct values and the comparison budget is 5,000 signatures. Check skipped counts and gaps. Static TypeScript checks use a pattern for direct named declarations and relative consumers. Reexports, aliases and generated code need compiler validation. OpenAPI supports local JSON and YAML references under repository paths. Remote references and YAML aliases are excluded.

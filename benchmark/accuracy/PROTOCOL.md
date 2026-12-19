# RC.2 limit and guard diagnostics

Freeze the detector at [f6b1088](https://github.com/Moeeryani/mergeproof/commit/f6b108824ad50038f5ae63d40b02e3c1bdec48f5). Commit [cases and labels](cases.mjs) before scoring. Keep this separate from [beta.2](../mergeproof-bench/PROTOCOL.md). These synthetic cases test mechanisms suggested by known failures. They cannot validate a fix or estimate production precision. Reserve new unseen projects and independent labels for a detector revision.

## Expected outcomes

Use one file per operand. Start at 12 and 48. Increase the first value to 24 plus an offset on one branch and lower the second to 24 on the other. Check the base, both parents and the actual Git merge against the following contracts. Every parent must pass. Run each case in both directions. Expect 44 different merged trees and 88 directional observations.

| Contract | Offsets in order | Expected violations |
| --- | --- | --- |
| Quantity must fit stock of the same SKU, page size must fit the same service's cap | −1, 0, +1, +2 | no, no, yes, yes |
| Different SKU or service, each value independently valid from 0 to 50 | −1, 0, +1, +2 | no, no, no, no |
| Direct JavaScript comparison or unchanged value returned by a getter | −1, 0, +1, +2 | no, no, yes, yes |
| Getter returns the value minus one | −1, 0, +1, +2 | no, no, no, yes |

Cross both JSON domains with matching and different identities and with shared and separate directories. Keep names, counts and layout fixed when changing identity. For JavaScript use the same imports and vary only the expression that supplies the left operand. Read committed numbers and metadata without executing fixture code. Use arithmetic as the oracle.

## Scoring

Run deep evidence audits and check the candidate tree against Git. Require the E2 rule and both JSON endpoints or the source guard location to match. Record retained comparisons separately from warnings. Check both directions for agreement. Count each tree once in the primary table. Show false blocks, incomplete coverage, missing comparisons and unsupported call expressions separately. Use the [existing Wilson interval and tally](../mergeproof-bench/score.mjs) for each cohort. No aggregate score.

Also estimate the cost of two shortcuts on these fixtures only. Drop inferred warnings spanning directories and compare the lost positives to the avoided false warnings. Treat every getter as returning the raw imported value and compare against the transformed cases. Neither shortcut changes the detector.

# Cross-file identity evaluation

Pin [379669a](https://github.com/Moeeryani/mergeproof/commit/379669acd98b43328377e99d4e14eb9937c45e7c) against [e0c3988](https://github.com/Moeeryani/mergeproof/commit/e0c3988fa0e962632bad6349ad36a3dcbf95d960) before scoring. No tuning after evaluation. The [44 development trees](../PROTOCOL.md) and nine [regressions](../../../tests/limit-identity.test.mjs) informed the change. Preserve the saved outcomes from prior versions.

## Pagination

Use each of the [15 upstream expectations](../reserve/labels.jsonl) once. This is a constructed two-file projection. Put the request in client.json as pageSize and the maximum in provider.json as maxPageSize. Give both the project name as service. Do not supply the expected response to the detector. Start with a request of one and a maximum one above both values. The target changes the request and the source changes the maximum. Require both edits, passing base and parents and a merge matching Git. Keep projects without labels unscored.

The positive is an upstream rejection. Both a capped response and ordinary success are negatives. In a separate policy check, reuse a warning fingerprint from the **same detector** on a development merge with identical paths, request 9, maximum 5 and service "previous". Count real warnings retained or suppressed, separately from default scoring. Never apply these suppressions to a checkout. The unmodified candidate must lose no true warnings.

## Product identity

The pagination set does not test stock. Reserve [Cosmic Python's example domain](https://github.com/cosmicpython/code/tree/3e9871d62fb813d5206c0698974bdb54339fad6a) before inspecting its tests. Check upstream expectations for matching products with sufficient, equal or insufficient stock and different products. Keep unsupported or ambiguous cases unscored. Use data only. Do not execute upstream code. Pin the selected inputs and projection before scoring. Product identity controls are independent of pagination and may not be pooled with it.

## Report

For each tree record its Git identity, default verdict, coverage, comparison state and exact inferred-lte warning at the expected paths and pointers. Retain extra hits, missing comparisons and any gaps. Require E2 and merge-induced attribution for the expected warning. Report false blocks and precision and recall with denominators and 95% Wilson intervals. An unmatched positive counts as a miss. Group by cohort. Check the same inputs against both installed packages. Keep the raw labels, synthetic projections and any reuse of warning fingerprints separate. These checks cannot establish production accuracy or replace independent human review.

## Stock inputs fixed before replay

[The pinned tests](https://github.com/cosmicpython/code/blob/3e9871d62fb813d5206c0698974bdb54339fad6a/test_batches.py#L14-L35) supply three single-batch expectations for ELEGANT-LAMP. Project (quantity, stock) as (2, 20), (20, 2) and (2, 2). Only the middle request fails. Use the same base and edit construction as pagination with quantity and stock in separate files. The mismatched chair and toaster example cannot allocate even with ample chair inventory. It has no passing parents with only that batch and stays unscored. Exclude tests involving prior allocations or time ordering.

Separately construct two multi-batch controls from the [allocation rule](https://github.com/cosmicpython/code/blob/3e9871d62fb813d5206c0698974bdb54339fad6a/model.py#L11-L17) and [product equality requirement](https://github.com/cosmicpython/code/blob/3e9871d62fb813d5206c0698974bdb54339fad6a/model.py#L69-L70). Raise EXPENSIVE-TOASTER demand from one to ten. In the other branch drop UNCOMFORTABLE-CHAIR stock from 100 to two and matching toaster stock from eleven to ten or nine. Only nine causes a shortage. Score the matching batch and the unrelated batch separately by exact endpoint. The latter may never satisfy or limit the request. No added controls count as original upstream tests.

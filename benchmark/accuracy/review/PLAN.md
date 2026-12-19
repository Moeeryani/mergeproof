# Follow-up validation plan

Freeze [7fe6b71](https://github.com/Moeeryani/mergeproof/commit/7fe6b71833023be70fe72d98afa417160663e4ef) and use its verified package. No detector edits or tuning. Separate automated checks from independent human review. The two local experiments below are development evidence. They cannot estimate production accuracy.

## Local checks

1. Join orders to inventory by exact product identity, independently of discovery. Use complete records with one matching and multiple unrelated items. Change quantities in one parent and stock in the other. Reorder inventory and use nested records. Compare each failing endpoint with the reference join, including equality, a sufficient batch and a shortage. Check both branch directions, the actual Git tree and coverage. Test suppression reuse separately on fixed paths and values. Change only one sibling identifier. Include the documented 128-character boundary and deliberately unsupported data. Record misses, false warnings and retained raw findings. Never persist suppressions.
2. Run only the locally authored JavaScript fixtures. Use a limit of 16 and requests 15, 16 and 17. Raise the request from 4 and lower the maximum from 32. Both parents and the base must execute successfully. Test the following guards against the same request and maximum imports. A rejection must throw the designated error. Treat other execution errors as invalid. Inspect exact source-constraint evidence and retained comparisons, even on PASS. Count a tree once. Keep direct, computed and shadowed cases separate.

| Guard | Expected rejections in ascending request order |
| --- | --- |
| Direct comparison | no, no, yes |
| Getter on request or maximum | no, no, yes |
| Request plus one via getter | no, yes, yes |
| Request minus one via getter | no, no, no |
| Getter capped at the maximum | no, no, no |
| Local getter shadowing an outer request getter and returning four | no, no, no |

## Future pagination evaluation

Reserve [six projects](pins.json) before reading their test files. Compare owner/name and all reachable commit IDs to the recorded benchmark tree at 7fe6b71 and to one another. Keep earlier pagination projects separate. Use only public Git objects as data. No upstream code, application, CI workflow or dependency installation. Look for upstream tests with an explicit request above a known maximum and an assertion of successful capping or rejection. Include a nearby equal or smaller positive request if directly supported. Record exact test locations, input, bound, outcome and exclusions. Do not treat page numbers, default sizes, a short final page or a numeric inequality as evidence of enforcement.

Keep these projects out of development and do not score the new set now. Before using it pin a separate candidate and evaluation protocol. Preserve whether an API accepts a request and how many items it returns as different questions. Never derive an input feature from the expected result. These are test expectations, not production merge failures.

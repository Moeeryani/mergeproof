# Framework and application verification

[Explore all three studies](../explorer.html) by downloading the HTML and opening it locally. The explorer displays separate cohorts. Only the registry dataset is scored against independent labels for identifier collisions.

## Recorded failures

The [six upstream fixes](repairs.json) were selected from migration-related commit messages. The [repair replay](repair-results.jsonl) uses Django's MigrationGraph to check literal same-app dependencies independently. No downloaded application is imported.

| Project | Broken revision | Upstream repair | Git simulation |
|---|---|---|---|
| wger nutrition | 7037ac9d8 | b912a7546 | 3 conflict paths |
| wger nutrition | 2fc866c1f | f5d70a55f | Clean, identical tree |
| wger exercises | ed2d7be5d | b20f14fd7 | 4 conflict paths |
| wger core | f99cfbd17 | 4d94500c8 | 26 conflict paths |
| Django Helpdesk | a9f073cc | 50587909 | Clean, identical tree |
| pretalx schedule | af580d813 | 353bb6d66 | Single-parent change and revert |

For the first five, the base and both parents each have one leaf. Each recorded merge has two leaves. Each repair restores a single leaf. The final case introduced a missing parent dependency. Its immediate revert restores a valid graph. MergeProof reported the expected issue in all six and cleared it after each repair. Broader source scans had gaps on the first five cases. These checks establish graph failures, not full application test results.

## New project sample

The [manifest](pins.json) includes up to six recent two-parent merges and three non-merge changes touching Python or JavaScript/TypeScript per repository. The [146 results](results.jsonl) cover 89 recorded merges and 57 updates across 19 projects. The runner verified each recorded tree. Thirteen comparisons reported incomplete coverage. Inspect skipDetails for template syntax, oversized files and unsupported syntax. Two comparisons reached the module cap. The 32 rule findings in this sample are unscored. No route collision was independently established in this history sample.

Separate [dispatch experiments](dispatch.mjs) create disposable FastAPI, Flask and Express applications. In each, a request returns a missing response in the base, the first handler in the target, the second in the source, and the first in the candidate. The other branch's handler becomes unreachable for that request. The test checks the real Git merge tree against the simulation before executing the synthetic handlers.

## Reproduce

Use Node 20+, Git 2.38+ and Python 3.14 for the history sample. Use a separate Python environment with Django 5.2 for graph checks. Install FastAPI, Flask, httpx, Express and supertest only for the dispatch experiment. Clone the pinned repositories into a dedicated empty cache as bare single-branch clones named owner--repository.

```sh
python3 -c 'import json,subprocess,sys,pathlib
for item in json.load(open("benchmark/frameworks/pins.json")):
 p=item["project"]
 subprocess.run(["git","clone","--bare","--no-tags","--single-branch","https://github.com/"+p+".git",pathlib.Path(sys.argv[1])/p.replace("/","--")],check=True)' "$CACHE"
node benchmark/frameworks/replay.mjs "$CACHE"
python3 -B benchmark/frameworks/repairs.py "$CACHE"
NODE_PATH="$PWD/node_modules" node benchmark/frameworks/dispatch.mjs
node benchmark/explorer.mjs
```

The explorer uses the checked-in JSONL files. The replay prints fresh results to stdout. Force pushes may make older commits unavailable.

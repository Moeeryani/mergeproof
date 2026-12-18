# Competitive benchmarks

## Beta.2 local comparisons

[Reproduce the runs](benchmark/mergeproof-bench/README.md) · [Raw observations](benchmark/mergeproof-bench/compare.json) · [Linux environment and limitations](docs/verification/v0.4.0-beta.2.md)

| Workflow | Matched expectations | Median ms | p95 ms | Maximum RSS KiB |
| --- | ---: | ---: | ---: | ---: |
| MergeProof scan, OpenAPI pair | 12/12 | 333.13 | 400.35 | 46,744 |
| oasdiff 1.45.0, same specifications | 12/12 | 12.96 | 19.79 | 20,944 |
| Git diff --check, marker paths | 31/33 | 2.13 | 3.02 | 11,648 |

For each of two one-file changes, use three pairs of fresh processes. MergeProof reuses a private cache within each pair. The oasdiff command compares two extracted specifications directly. Both tools identified the removed POST /pay and stayed silent on the control for that operation. The phase labels describe run order. OS caches were uncontrolled. Timings include process startup, exclude installation and use nearest-rank percentiles.

Separately, check only Git’s leftover-marker diagnostic on 17 positive paths and 16 repairs. Two paths with eight-character markers in actions/cache went unreported. Git examines added lines and MergeProof inspects the resulting file. The repeated fixtures and different workloads cannot establish a tool ranking.

## Charge and limit

Start with a narrow question. Does a clean Git merge preserve charge ≤ limit? Reproduce from the feature checkout with Node 24 and Git 2.56. This creates disposable repositories, uses the same commits for both tools and checks the actual merge independently of the report.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {domains, scenario} from './benchmark/fixtures.mjs'
import {audit} from './skills/mergeproof/scripts/audit.mjs'
for (const i of [0, 8]) {
  const f = scenario(domains[0], i)
  try {
    const r = audit('feature', 'main', {cwd:f.cwd, deep:true})
    for (const ref of ['main^', 'main', 'feature']) assert(f.oracle(ref))
    f.git('merge', '--no-edit', 'feature')
    assert.equal(f.git('rev-parse', 'HEAD^{tree}'), r.tree)
    assert.equal(f.oracle('HEAD'), i === 8)
    assert.equal(r.findings.some(x => x.rule === 'checkout'), i === 0)
    console.log(i, r.verdict, r.findings.length)
    if (!i) {
      f.repair()
      assert(f.oracle('HEAD'))
    }
  } finally { f.close() }
}
JS
```

The [fixture](benchmark/fixtures.mjs) declares the rule in advance. Git merges both pairs. Case 0 combines 106 and 102 and breaks the contract. Restoring 108 passes the independent arithmetic check. Observed on Linux with Node 24.22.3 and Git 2.56.1, case 0 returned BLOCK with one finding and case 8 returned REVIEW with none. Case 8 combines 186 and 187 safely. Git supplies a tree, so exclude it from defect precision. Count the named finding independently of the verdict. This tiny controlled comparison measures neither general accuracy nor superiority.

## OpenAPI comparison

Use [oasdiff 1.45.0](https://github.com/oasdiff/oasdiff/releases/tag/v1.45.0) on PATH with default rules. We checked the Linux amd64 tarball against the release asset SHA-256 `faf630348c2618d855cefa27ecb3b35dd72e3cc4b8d938b9bc3a6cc2689c7d38`. Run `oasdiff --version` and `node benchmark/compare-openapi.mjs`. No hosted account or project installation is needed.

The [script](benchmark/compare-openapi.mjs) puts an unrelated note on the target and edits a synthetic OpenAPI 3.0.3 spec on the source. It checks that Git and MergeProof produce the same tree. oasdiff compares the target spec with that actual merged spec using `breaking --fail-on ERR -f json`. MergeProof runs a deep audit of the two refs.

| Observed on Linux, Node 24.22.3 | MergeProof RC.1 | oasdiff 1.45.0 |
| --- | --- | --- |
| Remove POST /pay without deprecation | BLOCK, route-removed | Exit 1, api-path-removed-without-deprecation |
| Change only the API description | REVIEW, zero findings | Exit 0, empty list |

Both tools identified the removal. oasdiff explicitly named the lack of deprecation. The removal was already present on the source branch. This pair tests a structural change, unlike the combined-only checkout example. It gives no basis to claim wider OpenAPI coverage or compare speed.

## Extension protocol for 0.4 beta.2

1. Freeze the [matrix](COMPETITORS.md), input hashes, editions, configurations, default and configured tracks and expected outcomes before testing. Reserve whole projects for blind evaluation. Have a second reviewer establish labels with a failing test and repair. Disclose that the declared contract gives advance knowledge.
2. For merge drivers, compare resolved trees on supported syntax edits and run the same oracle afterward. For worktrees count setup time and wrong-tip errors. For queues compare identical CI with and without the assertion on the exact merge group. Record actual order and missing triggers.
3. Give reviewers both diffs and the same rule in a configured track. Ask “Which snapshot first violates charge ≤ limit? Cite both values.” Run five fresh sessions, pin model where possible and blind graders to the product. For scanners run each tree with defaults and then equivalent custom rules. Report rule-writing effort. Use only approved synthetic inputs for hosted services.
4. For Pact use a verified consumer interaction and provider. For oasdiff use a breaking OpenAPI change and an unchanged-schema control. Score only the shared supported task. Leave unavailable tools, unmodeled inputs and service failures visible and unranked.
5. Publish one row per trial with tool/version, OS, hashes, config, setup minutes, run time, peak memory, oracle, observed finding, attribution, gaps, repair and evidence link. Repeat deterministic runs cold and warm three times. Publish raw runs, discrepancies and [scoring rules](SUCCESS_METRICS.md). Keep historical replay, synthetic results and external trials separate.

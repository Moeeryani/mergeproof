# Cross-file identity results · RC.2

[Candidate 379669a](https://github.com/Moeeryani/mergeproof/commit/379669acd98b43328377e99d4e14eb9937c45e7c) · [Previous e0c3988](https://github.com/Moeeryani/mergeproof/commit/e0c3988fa0e962632bad6349ad36a3dcbf95d960) · [Plan](PLAN.md) · [Previous observations](baseline.jsonl) · [Candidate observations](candidate.jsonl)

**The change removes unrelated product warnings and protects against reusing a warning suppression on another named service.** It does not distinguish hard API limits from servers that accept large requests and return fewer items. Keep these warnings advisory and check the response contract. See [migration guidance](../../../docs/discovery.md#product-identity-and-suppressions).

## Development and review

[Discovery](../../../skills/mergeproof/scripts/discover.mjs) checks sibling identities using the same anchored record selectors as the numeric fields. It skips a quantity/stock inference only for distinct stable SKU tokens with numeric values throughout. The endpoint signature still deduplicates explicit policy rules before the suggestion ID incorporates available identity metadata. This preserves enforcement for an explicitly declared substitution. The fingerprint can change without exposing a new raw field in reports. As before, existing array selectors can contain identifiers.

An initial version treated different service names as independent. A [caller/provider regression](../../../tests/limit-identity.test.mjs) showed this lost a real warning. The pinned version retains the comparison and uses service identity only for the suggestion ID. The nine tests also cover strict policy, scan, ambiguous identifiers, changing identities in both directions, missing stock, explicit rules, suppression reuse, escaped paths, YAML and reordered arrays.

Across the [original 44 trees](../results.jsonl) and [new development run](development.jsonl), each run checked both branch directions. For the 32 JSON trees, TP/FP/FN/TN changed from 8/8/0/16 to 8/4/0/20. Precision rose from 8/16 to 8/12, with recall unchanged at 8/8. Eight unrelated SKU comparisons disappeared, including four warnings. The four false service warnings remain. No original JavaScript result changed. Three violations behind function calls remain unsupported. The separate [80 beta.2 trials](../../mergeproof-bench/mutations.jsonl) also stayed unchanged, including the unrelated charge and limit warnings. These development results cannot validate generalization.

## Held-out comparison

The candidate preceded [the evaluation plan](https://github.com/Moeeryani/mergeproof/commit/e856d86) and the [exact stock inputs](https://github.com/Moeeryani/mergeproof/commit/733736c). The replay projected test inputs into two-branch Git repositories. It did not run upstream applications. These are constructed comparisons with external behavioral expectations. The two extra multi-batch examples are authored controls. Keep all these cases out of future holdouts.

| Cohort or endpoint | Previous TP/FP/FN/TN | Candidate TP/FP/FN/TN | Candidate precision, 95% Wilson | Candidate recall, 95% Wilson |
| --- | --- | --- | --- | --- |
| Pagination | 3/4/0/8 | 3/4/0/8 | 3/7, 42.9% (15.8–75.0%) | 3/3, 100% (43.9–100%) |
| Single matching batch | 1/0/0/2 | 1/0/0/2 | 1/1, 100% (20.7–100%) | 1/1, 100% (20.7–100%) |
| Multi-batch, ordered product | 1/0/0/1 | 1/0/0/1 | 1/1, 100% (20.7–100%) | 1/1, 100% (20.7–100%) |
| Multi-batch, unrelated product | 0/2/0/0 | 0/0/0/2 | Undefined | Undefined |

Both packages agreed with Git on all 20 projections. Each reported complete coverage with zero additional signals outside the recorded endpoints and zero false blocks under default evidence policy. Only the two unrelated batch comparisons were absent on the candidate. Both endpoints in a multi-batch row refer to the same merge. Never add those rows to count trees.

- **Pagination.** [15 examples from five projects](../reserve/README.md) yielded 13 unique projected trees. Forward and backward requests become identical after field renaming, as do the two FastAPI transport variants. Deduplicating by tree gives 2/4/0/7 for both packages. Two projects had no usable labels. All four default false warnings correspond to successful capped responses. The cases cluster by project and the intervals describe rows only.
- **Suppression reuse.** A separate in-memory policy used a warning for the same endpoints on a different service. The previous build changed all three true warnings to PASS. The candidate retained all three as REVIEW. It also retained the four warnings on capped responses. No suppression contributed to default scoring.
- **Stock.** [Cosmic Python](https://github.com/cosmicpython/code/blob/3e9871d62fb813d5206c0698974bdb54339fad6a/test_batches.py#L14-L35) is an educational project. The mismatched SKU test alone lacks passing parents. The two constructed controls instead include a matching toaster batch and an unrelated chair batch. The candidate drops both chair warnings, passes the exact boundary and keeps the toaster shortage at nine units against ten requested. Separate product identifiers do not rule out an intentional substitution contract. Declare that relationship explicitly.

## Candidate verification

Two clean clones produced the same 318,493-byte npm archive, SHA-256 `e74e66a24f7d54a7d9f3079c0cb79ffa048bc3aa4a1124c46aa003f637b976ea`. The [prior archive](../../../docs/verification/v0.4.0-rc.2-advisories.md#package-and-self-review) had SHA-256 `98eec95faaadbf61461768fe6dae339df0394be0ac547e3f35cb85aeb33975ee`. Both carry version 0.4.0-rc.2. Use the hashes when comparing or rolling back. Only discovery and its guide changed in the package. Recheck suppressions and start with a fresh scan cache.

On Linux x86-64, Node 20.20.2, 22.24.0, 24.22.3 and 26.15.1 each passed 323 local tests with property adapters plus four local integrations. The composite Action was excluded. Node 20 and 24 reproduced both sets of identity observations and scores byte for byte. The packaged CLI checked against the source and prior API sample. All 80 archive entries matched, the eight malformed archives were rejected and the 23 legacy cases agreed. All four versions passed offline clean and global installs and upgrades from 0.3.0, 0.3.1-beta.2 and 0.3.1-rc.1. Five SARIF verdicts passed schema validation on each version. Cold and warm scans agreed with the installed audit on matching and unrelated SKU fixtures. A prior suppression could no longer hide the matching SKU violation.

All four versions separately passed the 13 [Docker cases](../../../TESTING.md#docker-verification) on the five [reviewed image IDs](../../../docs/verification/v0.4.0-rc.2-patched.md). That gives 1,360 passes including repetitions. Node 20 also listed unrelated cases excluded by the name filters. No selected case was skipped.

Node 24 ran on the local rootless engine. Its container list ended empty, but the host left 100 exited containerd shim processes unreaped. Its cgroup driver was disabled, so this run establishes behavior only. I stopped the host matrix launcher after the Node 24 test driver completed. Node 20, 22 and 26 ran in separate disposable offline Linux guests. A plain Python image probe in each confirmed a 256 MiB limit, one CPU and a 64-process cap. Each guest recorded 100 test container starts, exits and removals, then shut down. The guest sources for the detector, tests, verification scripts and runners matched the candidate.

The installed audit and scan of [24c3a9c](https://github.com/Moeeryani/mergeproof/commit/24c3a9c67494df9404cfe1627ba61e2b56bbd582) against main at 7b43f7c matched Git's tree and passed with 182 parsed inputs, no findings and no coverage gaps. Both the [historical replay instructions](../../../docs/verification/v0.4.0-rc.2-accuracy.md#reproduce-locally) and the steps below reproduced the stored rows in clean clones.

These checks cover the revised detector. Earlier dependency advisories, large historical replays, performance measurements and editor builds remain tied to their [reviewed revisions](../../../docs/verification/v0.4.0-rc.2-advisories.md). Keep publication on hold and the [independent review gates](../../../docs/releases/v0.4.0.md#rc2--independent-verification) open.

## Reproduce offline

From a full checkout with both revisions, use Git with SHA-1 repositories, npm and Node 20 or 24. Use only reviewed local commits. The following builds in disposable clones and installs locally without network or lifecycle scripts. Scores go to standard error and rows to standard output.

```sh
set -eu
umask 022
out=$(mktemp -d)
dir=benchmark/accuracy/identity
for build in baseline candidate; do
  case "$build" in
    baseline) ref=e0c3988fa0e962632bad6349ad36a3dcbf95d960 ;;
    candidate) ref=379669acd98b43328377e99d4e14eb9937c45e7c ;;
  esac
  git clone -q --local --no-checkout . "$out/$build"
  git -C "$out/$build" switch -q --detach "$ref"
  archive=$(cd "$out/$build" && npm pack --offline --ignore-scripts --silent)
  python3 scripts/verify-package.py "$out/$build/$archive" "$ref" --release
  prefix="$out/$build-install"
  npm install --prefix "$prefix" --offline --ignore-scripts --no-audit --no-fund "$out/$build/$archive"
  node "$dir/replay.mjs" "$prefix/node_modules/@moeeryani/mergeproof" > "$out/$build.jsonl" 2> "$out/$build.json"
  cmp "$dir/$build.jsonl" "$out/$build.jsonl"
  cat "$out/$build.json"
done
(cd "$out/candidate" && node --test tests/limit-identity.test.mjs)
(cd "$out/candidate" && node benchmark/accuracy/replay.mjs) > "$out/development.jsonl"
cmp "$dir/development.jsonl" "$out/development.jsonl"
```

# Roadmap

[16-release plan](RELEASE_PLAN.md) · [Release checklist](RELEASE_CHECKLIST.md) · [Testing](TESTING.md) · [Benchmarks](BENCHMARKS.md)

## Next steps

Measure false alarms by rule on more recorded failures with verified repairs. Expand coverage of dynamic calls and large repositories. Complete native Linux, macOS and Docker checks and the independent evaluation. See [v0.4.0 verification](docs/verification/v0.4.0.md).

## v0.3.0

See the [release guide](docs/guide.md), [registry checks](benchmark/registry/README.md) and [framework replay](benchmark/frameworks/README.md).

## v0.2.0

- Automatic JSON and YAML rule suggestions with historical evidence and policy export.
- [Public history replay](benchmark/PUBLIC.md) and controlled cases using a storefront schema.
- Optional Docker checks of both parents and the candidate.
- YAML OpenAPI references, TypeScript named consumers, committed conflict markers and local annotation export.
- Changed-path filtering, stable record selectors, migration graph checks and identifier collision detection.

## Next validation work

1. Collect anonymized, maintainer-confirmed failures involving two passing parents. Keep unseen projects separate and report misses as well as false alarms.
2. Extend discovery to application code and disambiguate renamed entities when all stable keys change.
3. Reduce peak memory on large repositories and validate repeated runs on additional monorepos.
4. Run the same prompts through independent agent runtimes and compare their reports to the pinned cases. Installer checks cover only file placement and execution of the bundled helper.
5. Evaluate publishing optional PR review comments after maintainers validate annotation quality. Keep posting off by default.

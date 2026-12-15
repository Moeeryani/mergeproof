# Roadmap

## v0.2.0 preview

- Automatic JSON rule suggestions with historical evidence and policy export.
- [Public history replay](benchmark/PUBLIC.md) and controlled cases using a storefront schema.
- Optional Docker checks of both parents and the candidate.
- YAML OpenAPI references, TypeScript named consumers, committed conflict markers and local annotation export.
- Git object batching and shared inspection limits.

## Next validation work

1. Collect anonymized, maintainer-confirmed failures involving two passing parents. Keep unseen projects separate and report misses as well as false alarms.
2. Expand dynamic business-rule discovery beyond JSON and distinguish renamed entities from moved array indexes.
3. Address incomplete scans on large repositories with incremental dependency indexes. Measure time, peak memory and coverage.
4. Run the same prompts through independent agent runtimes and compare their reports to the pinned cases. Installer checks cover only file placement and execution of the bundled helper.
5. Evaluate publishing optional PR review comments after maintainers validate annotation quality. Keep posting off by default.

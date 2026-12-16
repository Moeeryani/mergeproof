# Roadmap

## 0.3 development

The [second alpha](docs/alpha.md) adds [100 reconstructed registry conflicts and 500 controls](benchmark/registry/README.md). Before stable release, expand independent testing across unrelated projects and recorded failures with verified repairs. Measure false alarms by rule and test resource limits on large complete repositories. Keep path-only inventories and generated cases separate. Review scope resolution, dynamic calls and parser skips. Validate editor, CI and MCP clients end to end, test the package on supported operating systems and review public examples before publication. Further work includes an extensible rule API, framework-specific application test generation and a public benchmark explorer.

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

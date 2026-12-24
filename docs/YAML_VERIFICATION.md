# YAML Tools verification

## Engines, guides and native toolchains

Run this command from the repository root:

```sh
./scripts/verify-yaml-tools.sh --native
```

The runner executes both documented examples (basic and advanced) for all 146 tools in `docs/yaml-tools-manifest.json`—including the 2 upgraded/moved JSON converters (`yaml-to-json`, `json-to-yaml`) and the 2 linked XML converters (`yaml-to-xml`, `xml-to-yaml`)—and compares every output byte-for-byte against `shadowtools/frontend/src/tools/docs/yaml/examples.json`. It loads the TypeScript sources directly through the in-repo `rolldown` bundler (`shadowtools/frontend/scripts/load-yaml-ts.mjs`) with no external global dependencies.

| Group | Tool entries | Example comparisons |
| --- | ---: | ---: |
| Formatting & Editing | 10 | 20 |
| Validation & Analysis | 10 | 20 |
| Conversion | 25 | 50 |
| Query & Transformation | 10 | 20 |
| Generation | 8 | 16 |
| Comparison & Processing | 10 | 20 |
| Security | 8 | 16 |
| Docker & Kubernetes | 25 | 50 |
| CI/CD & Automation | 15 | 30 |
| Application & API Configuration | 13 | 26 |
| Learning & References | 12 | 24 |
| **Total** | **146** | **292** |

Native host toolchain compilation checks (`--native`) passed 6/6 across both examples of each supported language:

| Model output | Verification |
| --- | --- |
| TypeScript (`yaml-to-typescript`) | Compiled 2/2 examples with in-repo `tsc --strict --noEmit` |
| Python (`yaml-to-python`) | Compiled 2/2 examples with `python3 -m py_compile` |
| Java (`yaml-to-java`) | Compiled 2/2 examples with JDK 25 `javac` |
| C#, Kotlin, Go, PHP | Example output verified by the engine runner and injection tests; host compilers were unavailable (covered by `--docker`) |

## Vitest regression suite

All 8 YAML test files pass (**381/381 tests**):

| Test file | Scope | Tests passed |
| --- | --- | ---: |
| `src/tools/client/yaml/__tests__/core.test.ts` | YAML 1.1/1.2 resolution, AST preservation, binary/bigint/special keys, alias/size/depth budgets | 16 |
| `src/tools/client/yaml/__tests__/boundaries.test.ts` | Golden fixtures, multiline chomping/indent, exact line/column diagnostics, prototype pollution, alias bombs, escape/unescape | 10 |
| `src/tools/client/yaml/__tests__/conversions.test.ts` | All conversion pairs, round-trips (JSON, XML, CSV, TOML, Excel, Properties, ENV, INI), loss notes, SQL/Markdown/Go escaping | 37 |
| `src/tools/client/yaml/__tests__/workflows.test.ts` | AST comment preservation, semantic comparison, merge strategies, flatten/unflatten styles, duplicate removal, masking recovery, local schema | 11 |
| `src/tools/client/yaml/__tests__/platform.test.ts` | All Docker/K8s/Helm/Kustomize/CI/Spring/OpenAPI/AsyncAPI/Traefik/HAProxy/CloudFormation samples and generator->validator round-trips | 91 |
| `src/tools/client/yaml/__tests__/generators.test.ts` | Hostile-input injection safety across all 35+ platform/generic/code generators | 43 |
| `src/tools/client/yaml/__tests__/profiles.test.ts` | Security scanners (PyYAML/SnakeYAML/Ruby/JS tags, secrets, sanitizer, config checks) + explicit rejection of unsupported constructs across all bounded profiles | 12 |
| `src/tools/client/yaml/__tests__/docs.test.ts` | 146 individually authored EN+KH guides (uniqueness, min length, Jaccard similarity < 0.90, real engine errors, option parity, 4 i18n bundles, 292/292 exact output matches, 12 offline references) | 161 |
| **Total YAML suite** | **8 files** | **381** |

Contract, manifest, and golden-parity suites also passed:
- `src/tools/__tests__/pilot-tools.test.ts`: passed
- `src/workspace/__tests__/new-tool-contract.test.ts`: passed (0 duplicate slugs, exact engine-to-slug parity across every category)
- `src/tools/client/__tests__/golden-parity.test.ts`: passed (existing `json-to-yaml` and `yaml-to-json` parity preserved)
- `src/__tests__/pdf-curation.test.tsx`: 4/4 passed

Note on repository-wide frontend checks while a concurrent SQL Tools worker is active on the same branch:
- `npx tsc --noEmit` reported **0 errors** in YAML files, `host.tsx`, and all non-SQL code (remaining TS errors are solely in the SQL worker's in-progress `src/tools/client/sql/` and `src/workspace/screens/sql/`).
- `npx eslint src/tools/client/yaml src/tools/docs/yaml src/workspace/screens/yaml src/workspace/host.tsx --max-warnings 0` passed with **0 errors, 0 warnings**.
- `npx prettier --check` passed on all touched YAML source, test, doc, screen, and script files plus `host.tsx`.
- `npm run i18n:check` passed (`4508` keys verified across EN and KH).

## Backend migration and Maven tests

`V60__yaml_tools.sql` was regenerated from `shadowtools/frontend/scripts/export-yaml-specs.mjs` (`142` new tool definitions, `2` moved JSON converters linked back to `data-formats`, `2` linked XML converters owned by V59, `1` legacy `yaml-formatter` updated in place when present).

Scoped Maven integration tests ran offline against H2 with JDK 25 (`-o -Daether.syncContext.named.factory=noop` and the Byte Buddy agent):

| Backend test class | Tests passed |
| --- | ---: |
| `YamlSeedApiTest` | 1 |
| `XmlSeedApiTest` | 1 |
| `CategoryApiTest` | 19 |
| `CategoryHierarchyApiTest` | 14 |
| `CategorySecurityApiTest` | 9 |
| `PdfPlatformSecurityTest` | 5 |
| **Total** | **49** |

## Coordinator verification (not run in sandbox)

The following checks could not be executed inside the sandbox and must be run by the coordinator after backing up the dev DB, applying `V60__yaml_tools.sql`, and rebuilding the stack:

1. **Docker toolchain checks (18 checks skipped in sandbox because `/var/run/docker.sock` is denied)**:
   ```sh
   ./scripts/verify-yaml-tools.sh --native --docker
   ```
   Covers `yamllint`, `kubeconform` (with `YAML_VERIFY_K8S_SCHEMAS`), `docker compose config`, `actionlint`, `ansible-playbook --syntax-check`, `helm lint`/`helm template`, `promtool check config`, `amtool check-config`, OpenAPI validator, AsyncAPI validator, `cfn-lint`, and container compilers for Java, TypeScript, Python, C#, Kotlin, Go, and PHP. Missing local images are skipped cleanly with pass/fail/skip totals.
2. **Real browser verification (not run in sandbox because `playwright-core` is not installed locally and V60 is not applied to the running dev DB)**:
   ```sh
   cd shadowtools/frontend
   node scripts/verify-yaml-ui.mjs --url http://localhost:3300
   ```
   Drives all 146 YAML tools across all 4 variants (`desktop-en-light`, `desktop-kh-dark`, `phone-en-dark`, `phone-kh-light`) using only the one-click **Sample** button (including `excel-to-yaml`'s built-in sample `.xlsx` loader and all 35 form generators) with zero per-tool special cases, asserting visible results and zero console/page errors.
3. **Database migration & stack rebuild**:
   - Take a `pg_dump` backup into `backups/` before applying `V60__yaml_tools.sql`.
   - Apply `V60__yaml_tools.sql` and rebuild/restart the backend and frontend containers.
   - Run the full Maven suite (including the socket-dependent scanner tests) outside the sandbox.

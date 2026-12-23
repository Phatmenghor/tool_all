# Project cleanup (Java backends)

Scope: `movie/backend`, `shadowtools/backend`, `shadowtools/free-api`, `resource-storage`.

## VS Code Problems panel (855 entries)

Cause: the Eclipse JDT language server turns on null analysis because Spring's
`@NonNull`/`@Nullable` are on the classpath. That produced the "Null type safety",
"Missing non-null annotation" and "return type is incompatible with @NonNull" warnings in
`movie/backend` (about 850 of 855).

Fix (configuration): `.vscode/settings.json` now sets `"java.compile.nullAnalysis.mode": "disabled"`
(was `automatic`). Existing keys were kept. No `@SuppressWarnings("null")` was added anywhere.
Reload the Java window ("Java: Clean Java Language Server Workspace") for the panel to refresh.

The Spring Boot notice ("OSS support for 3.5.x ended 2026-06-30") remains, see "Spring Boot" below.

## Warnings reproduced and fixed

Counted with javac `-Xlint:all` and with Eclipse's own compiler (ecj 3.46, the engine behind JDT) using
unused import/private/local/argument, serial, deprecation, unchecked, resource, static-access warnings.

| Project | javac before -> after | ecj before -> after |
|---|---|---|
| resource-storage | 3 -> 0 | 20 -> 10 |
| shadowtools/free-api | 8 -> 0 | 32 -> 7 |
| movie/backend | 10 -> 6 | 35 -> 25 |
| shadowtools/backend | 21 -> 4 | 80 -> 41 |

(javac counts exclude the one informational "no processor claimed" line.)

Removed or fixed:
- 40 unused imports in 16 files (main and test).
- Unused fields: `PublicCategoryController.securityUtils`, `CategoryServiceImpl.toolContentService`
  and `toolContentMapper` (with their imports); test fields `FilePropertiesTest.TEST_KEY`,
  `CatalogModelsTest.PEERTUBE`, `DnsScannerTest.loop`, unused local `order` in `CategoryHierarchyApiTest`.
- Unused parameters on private methods: `UsageStatsServiceImpl.ranks(previous)`,
  `CategoryEditor.applyTranslations(creating)`, `HttpScanService.build(sampleLimit)`,
  `MiniDnsClient.decode(typeName)`, `PinnedHttpClient.readLine(count)` and `keep(counted)`.
- Unnecessary cast in `UsageStatsServiceImpl`; redundant type argument in `VideoResponseAssembler`.
- Deprecated API: `Specification.where(...)` (marked for removal) replaced by `BaseSpecification.<T>active()`
  in 7 specification classes; `JsonNode.fields()` replaced by `properties()` in `HttpLoggingAspect`
  and free-api `SeedRepository` (which now also closes its `/counts.json` stream).
- Static members accessed through subclasses (`CatalogSpecification`, `VideoProviderSpecification`,
  `CatalogRepository`, `PaginationUtils`, `ImageProcessor`) now use the declaring type.
- `serialVersionUID` added to 18 serializable classes (exceptions, `*Id` keys, Jackson deserializers,
  `CustomUserDetails`); non-serializable fields in the three exception classes marked `transient`.
- `shadowtools/backend/lombok.config` added (`lombok.jacksonized.jacksonVersion += 2`) to remove the
  ambiguous Jackson2/Jackson3 `@Jacksonized` warning; same setting as movie and resource-storage.

## Left on purpose

- "Potential resource leak" on `SpringApplication.run`, `ResponseEntity` bodies, Spring `ResponseEntity`
  writers and test helpers: false positives (Spring owns the lifecycle).
- Unused parameters in `@ExceptionHandler` methods and the `ProductionSecrets secrets` parameter of
  `ProductionDatabaseConfiguration`: required by the framework signature or used to force bean ordering.
- `throws IOException` on public `VideoProviderHttp` / `UpstreamApiResponse` methods: part of the API.
- A few test-only hiding/redundant-type-argument notes.

## Dead code and dependencies

- Orphan check (every non-Spring-stereotype class under `src/main/java` searched by name across main,
  test, yml, xml, SQL, imports): no class unreferenced from main code in any of the four projects.
- `maven-dependency-plugin:3.10.0:analyze` (3.8.1 cannot read Java 25 bytecode). Every "unused declared"
  entry is a Spring Boot starter aggregator, a runtime-only driver (postgresql, jjwt-impl/jackson, flyway
  postgres, imageio-webp SPI) or used through config (springdoc, actuator for the compose healthcheck,
  prometheus, logstash encoder, mail, cache, redis, configuration-processor, h2 in tests). Nothing removed.
- Not done: scan of unused keys in `application*.yaml` / `api-rate-limits.yml` and unused public methods.

## Spring Boot

3.5.16 is the newest 3.5.x release on Maven Central, so there is no further 3.5 patch. Spring Boot 4.2.1 is
available but is a migration, not a version bump: `spring-boot-starter-aop` no longer exists (renamed),
Jackson 3 (`tools.jackson`) replaces Jackson 2 in auto-configuration, springdoc needs 3.x, and Flyway/test
starters were split into modules. A trial of `resource-storage` showed it fails at POM resolution
immediately. Not attempted; schedule as its own task per project, starting with `resource-storage`.

## Verification

- resource-storage: 189 tests, 0 failures.
- shadowtools/free-api: 233 tests, 0 failures.
- movie/backend: 294 tests, 0 failures.
- shadowtools/backend: 439 tests, 4 failures. All four are seed-count assertions invalidated by the
  uncommitted nginx migrations V56-V58 (for example `CategoryApiTest` expects 172 tools in the
  developer category and finds 287; `PdfPlatformSecurityTest` and `CategoryHierarchyApiTest` count groups).
  Not caused by this cleanup (no seed, SQL or test assertion was touched); they need the expected counts
  updated together with the nginx/XML migration work.

## Performance

No N+1 or unbounded query was fixed in this pass; none met in the touched files. Open for a later pass:
`UsageStatsServiceImpl.growing` loads two full period result sets into memory.

## Frontend and scripts

Scope: `shadowtools/frontend` (src, scripts, public, package.json). Nothing committed. The XML, Nginx
and docs-batch-2 areas were not edited.

### Diagnostics

| Check | Before | After |
|---|---|---|
| `tsc --noEmit --noUnusedLocals --noUnusedParameters` | 15 errors (13 unused `React` imports, 2 unused params) | 1, in `src/tools/client/nginx/tools/deployment.ts` (unused param `c`, owned by the nginx agent) |
| `eslint src scripts` with unused-vars, no-unreachable, no-empty, no-useless-escape, prefer-const | 22 warnings (17 useless regex escapes, 5 unused vars in `scripts/*.mjs`) | 0 |
| `tsc --noEmit` (repo tsconfig) | 0 | 0 from this work. 1 in `workspace/screens/xml/index.ts` (in progress, other agent) |
| `eslint src --max-warnings 0` | clean | clean |
| `prettier --check "src/**/*.{ts,tsx,json,css}"` | 108 files | 0 outside the XML and Nginx areas (those still have a few) |
| JSON parse of all `*.json`, YAML parse of all `*.yml`, `bash -n` on all `*.sh`, `node --check` on scripts | not run | all clean (shellcheck and yamllint are not installed) |

`noUnusedLocals`/`noUnusedParameters` were NOT enabled in `tsconfig.json`: they would fail on the one nginx
file above. Once that parameter is fixed, add both flags to `compilerOptions`; the rest of the tree is green.

### Removed

- Files: 28. Barrel `index.ts` files that nothing imported (components/admin, auth, layout, profile;
  features/auth, auth/account, auth/users, categories/admin, categories/tooladmin, feedback), `ui/alert-dialog.tsx`,
  `ui/pagination.tsx`, `tools/pdf/pdfium-shared.ts`, `tools/pdf/svg2pdf-es.d.ts`, `custom/app-page-header.tsx`,
  `custom/app-preset-chips.tsx`, 7 unused `shared/form-field/*` components, `public/wasm/pdfium.wasm` (4.6 MB,
  referenced nowhere), `public/fonts/Geist*.woff` (unused fonts).
- Dead declarations and unused imports: about 420 edits via a TypeScript-AST codemod driven by `tsc` unused
  diagnostics, run to a fixed point. This includes the unreferenced calculator, datetime and units engines left
  behind when the catalog was curated (`calculator/*`, `datetime/zones.ts`, `datetime/schedules.ts`),
  the `*_TOOL_SLUGS` / `*ExtraKey` helpers in `src/lib/*-tools.ts`, and unused thunks, services and types.
- Unused `export` keywords stripped from about 500 symbols that are only used inside their own file.
- 13 unused `React` imports, 17 useless regex escapes, 5 unused script variables.
- i18n: 221 keys removed from each of `en.json` and `kh.json` (442 entries): the `pdfMeta`, `nUp`, `booklet`,
  `pdfReader`, `pdfTables` and `tableEditor` groups that belong to PDF tools which no longer exist. Parity check
  and tests pass. `nginx-*`, `xml-*` and tool/catalog text prefixes were not touched.
- Dependencies (8): `@embedpdf/pdfium`, `@radix-ui/react-alert-dialog`, `framer-motion`, `nextjs-toploader`,
  `opentype.js`, `svg2pdf.js`, `@types/opentype.js`, `tsx`. `package-lock.json` regenerated.
- Verified before removal: dynamic imports, `pdf.worker.min.mjs` (kept: copied by `prebuild`), registries by
  string, scripts, CSS classes (none unused in `globals.css`), `public/` references.

### Tests

`vitest run --maxWorkers=2`: 2046 passed, 1 failed. The failure is `tool-tabs.test.tsx > deep-links to the
Documentation tab`: it expects the fallback doc for `nginx-config-validator`, and the new, untracked
`src/tools/docs/nginx` registry now supplies a real one. It belongs to the nginx docs work.

### Performance

- Dropped 5 unused dependencies and 4.6 MB of unreferenced wasm, which also shrinks the Docker context and
  `npm install`.
- Tool engines are already lazy per category (`client/index.ts` `import()`), so heavy libs (exceljs, jspdf,
  pdf-lib, mediabunny) are not in the shared bundle. No further safe quick win was found without profiling.

### Remaining and why

- 73 exports and 19 types still reported unused by knip, almost all re-exports in barrels
  (`components/custom`, `components/site`, `workspace/index.ts`) and shadcn primitives in `components/ui`.
  Kept as public API surface; trimming the barrels is a follow-up.
- `scripts/*.mjs` show as "unused files" in knip because they are npm or CLI entry points.
- Unlisted transitive imports: `fflate`, `decimal.js`, `server-only`, `postcss-load-config`. They resolve through
  other packages; declare them explicitly if you want strict installs.
- `@tiptap/*` (large) is imported statically from the admin tool-studio tabs; load `RichTextEditor` with
  `next/dynamic` to keep it out of the admin chunk. Not changed.
- `markdown-it` types (`@types/markdown-it`) look unused to knip but are needed by `office/word.ts`.
- `shared/tabular.ts` `protectCell` stays exported because the new XML converter imports it. Other helpers that
  the XML or Nginx agents add imports for later may have lost their `export`; if tsc reports "declares X
  locally, but it is not exported", restore the `export`.
- Not run: `npm run build` (memory), only the equivalent `tsc --noEmit`.

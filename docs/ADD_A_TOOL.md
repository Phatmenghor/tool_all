# Adding a tool

A browser tool needs three things. Nothing else in the app changes: the page, routing, usage tracking, favorites, history, share links and the admin lists all pick it up from the catalog.

1. **Catalog entry.** Add the tool to the catalog data with a new Flyway migration (`shadowtools/backend/src/main/resources/db/migration/V<next>__<tool>.sql`): slug, catalog, names and descriptions (English and Khmer), options, strategy `CLIENT_SIDE`, engine code, page copy. Look at `V52`/`V53` for a small example.
2. **Engine.** Put the function in the family folder under `shadowtools/frontend/src/tools/client/<family>/` and register it in that family's handlers, then add the slug to the right list in `src/tools/client/slugs.ts`. Run `npm run prebuild` (or `node scripts/generate-client-manifest.mjs`) to regenerate both manifests.
3. **Screen (optional).** The layout is inferred from the catalog options and the engine, so most tools need nothing. For a custom layout, add one registration to the family file in `src/workspace/screens/` (see `docs/WORKSPACE.md`).

Checks that fail if something is missing: `src/workspace/__tests__/new-tool-contract.test.ts` (engine, slug lists, manifest, no legacy page), the family test for the screen, and `golden-parity.test.ts` for engine output. Add a golden case for the new engine.

Not stored anywhere: inputs, files and results. Usage tracking records only the tool slug, the time and who opened it.

## Placement and documentation tab

- **Placement.** Every tool belongs to exactly one subcategory (and optionally one group of it); it can also be linked into other nodes. Set it in the migration (`subcategory_id`, `group_id`) or in the admin tool editor (Tool > General > Subcategory / Group / Also shown in). A tool without a subcategory cannot be saved. See `docs/api/categories.md`.
- **Documentation.** Every tool page has the tabs Tool, Documentation and Examples (`?tab=docs`, `?tab=examples`). Without work, the Documentation tab is built from the database content (steps, options, FAQs, limits, related). For a full guide add a typed `ToolDoc` (`src/tools/docs/types.ts`, English and Khmer text for every field), export it in an array from your module and add that array to `DOC_SOURCES` in `src/tools/docs/registry.ts`. Check completeness in a test with `docCoverage(slugs)` from `src/tools/docs/coverage.ts` (`expect(docCoverage(SLUGS).ok).toBe(true)`).

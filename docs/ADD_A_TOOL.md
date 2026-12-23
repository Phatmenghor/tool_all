# Adding a tool

A browser tool needs three things. Nothing else in the app changes: the page, routing, usage tracking, favorites, history, share links and the admin lists all pick it up from the catalog.

1. **Catalog entry.** Add the tool to the catalog data with a new Flyway migration (`shadowtools/backend/src/main/resources/db/migration/V<next>__<tool>.sql`): slug, catalog, names and descriptions (English and Khmer), options, strategy `CLIENT_SIDE`, engine code, page copy. Look at `V52`/`V53` for a small example.
2. **Engine.** Put the function in the family folder under `shadowtools/frontend/src/tools/client/<family>/` and register it in that family's handlers, then add the slug to the right list in `src/tools/client/slugs.ts`. Run `npm run prebuild` (or `node scripts/generate-client-manifest.mjs`) to regenerate both manifests.
3. **Screen (optional).** The layout is inferred from the catalog options and the engine, so most tools need nothing. For a custom layout, add one registration to the family file in `src/workspace/screens/` (see `docs/WORKSPACE.md`).

Checks that fail if something is missing: `src/workspace/__tests__/new-tool-contract.test.ts` (engine, slug lists, manifest, no legacy page), the family test for the screen, and `golden-parity.test.ts` for engine output. Add a golden case for the new engine.

Not stored anywhere: inputs, files and results. Usage tracking records only the tool slug, the time and who opened it.

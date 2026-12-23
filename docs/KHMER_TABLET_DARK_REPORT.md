# Khmer, tablet and dark-mode sweep (292 tools)

Status: BLOCKED, 0 of 292 tools verified.

- The site at http://localhost:3000 is down. The Docker daemon is not running after the session restart, and I was told not to restart services.
- The only server up is a Next dev server on :3100 (another agent's worktree). Its backend fetch fails (`TypeError: fetch failed`). Tool pages render only the shell, so tool UIs cannot be checked.
- Tool slugs come from `src/tools/client-manifest.json` (291). The tool list is fetched from the backend, which is also down.

Planned method (not yet run): Khmer via cookie `NEXT_LOCALE=kh` plus localStorage `shadowtools-locale=kh`. Theme via localStorage `shadowtools-theme`. Widths 375, 768 and 1280, light and dark. Checks: leftover English text, horizontal overflow, clipped text, contrast under 3:1, console errors.

Known from code reading, not browser-verified: PDF option labels and select options come from English literals in `src/tools/pdf/catalog.ts`. They are rendered raw in `src/workspace/panels/pdf-options-panel.tsx` (`f.label`), so they will show in English under Khmer. That file is under `src/tools/**`, which I was told not to edit. A render-side lookup in the panel with new `kh.json` keys would fix it.

| Tool | Widths/themes | Findings | Fixed |
| --- | --- | --- | --- |

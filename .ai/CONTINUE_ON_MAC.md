# Continue on the MacBook (written 2026-12-30)

## Before `git pull` (do this by hand, once)
This update stops tracking `.env` and `data/migration/tool_all_data.tar.gz`, so pulling deletes unchanged local copies.
```bash
mkdir -p ~/tool_all-keep && cp .env data/migration/tool_all_data.tar.gz ~/tool_all-keep/
git pull
mkdir -p data/migration && cp ~/tool_all-keep/.env . && cp ~/tool_all-keep/tool_all_data.tar.gz data/migration/
```
In `.env` you may set `SITE_NAME="Learning Mode"`.

## Prompt to paste into Claude Code
```
Continue the Learning Mode (formerly ShadowTools) work in this repo, branch development. Read .ai/PROJECT.md,
WORKFLOW.md, MEMORY.md, standards/rules.md and .ai/CONTINUE_ON_MAC.md, then finish everything listed under
"Not verified" and "Still open" there. Fix every failure without weakening tests, commit and push to development,
no production deploy, and report what passed, failed or was not tested.
```

## State
The app folder was renamed `shadowtools/` to `learning-mode/`. Java package names, database names and the media
project name are unchanged. Ignored local files (`node_modules`, `.env.local`, backend `data/`, `logs/`) may still
sit under an old `shadowtools/` folder after pulling: move what is needed, then delete the old folder.

Done in this round: native-style redesign (header, homepage, cards, infinite lists, tool pages, CodeMirror), new S
logo, full-screen sign-in screens (Google and Telegram are UI only), visible name "Learning Mode", admin tables that
patch rows without reloading, category and Subcategories pages (view/edit/delete, newest first, no manual order or
category "featured"), grouped sidebar, Verification page removed, Free API and Tool category pages simplified (only
"Auto testing done" and "Manual testing done"), usage logs with client IP (migration V94) and a 30-minute repeat
window, unused backend code removed and duplicate DTOs merged.

## Verified on the Mac (2026-12-30, final code)
- Backend: 552/552 on H2 and on PostgreSQL 16 (V94 and V95 apply, 0 failed); free-api, movie and resource-storage pass.
- Frontend: typecheck, lint, prettier, i18n, option specs, full vitest (25285 passed, 0 failed, 44 skipped), `next build`.
- Docker: `docker compose build` ok; backend and frontend containers healthy; page title reads "Learning Mode".
- Fixed on the way: Prettier (436 files), CodeMirror packages were not installed (`npm ci`), option spec default and stored
  site-name text renamed (V95), golden and doc outputs that the rename had broken, `parseJson` repeated-key scan was O(n^2)
  (a 1 MB repair took 17 s), unused mail settings and `getRecentTools` removed, backend tests aligned with the removed
  "create tool", "recent" and admin usage "get" endpoints, slow tests given longer timeouts (assertions unchanged).

## Not verified
- **Browser:** the admin pages, popups, Subcategories, usage logs, English and Khmer, light and dark, mobile. Not run
  (owner reviews; browser runs only if asked).
- **Application tests with a real browser** for per-tool screens.

## Still open (need the owner)
- Admin Tool category list lost bulk actions, CSV/Excel export, evidence import and the review panel; a failed test cannot be
  resolved from it. Subcategories cannot be moved to another parent from the screen. Confirm both are intended.
- The admin "create tool" endpoint is gone (tools come from migrations; a backend test now asserts that). Confirm.
- Credentials that were once committed must be rotated, the admin password first. The repo still holds a default admin
  e-mail and a default seed password in `application-*.yaml` and `.env.example`: replace them with required environment variables.
- Khmer wording has not been reviewed by a native speaker.

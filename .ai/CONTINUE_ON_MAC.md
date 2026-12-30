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

## Not verified
- **Backend: nothing was compiled or tested.** Run `bash scripts/verify-mac.sh`. Watch V94 on H2 and PostgreSQL,
  the MapStruct mappers, the `minLevel` category filter, the SQL in `AdminToolPreviewApiTest` and testing history.
- **Frontend tests:** only the TypeScript check and the translation check passed on the final code. The full test
  suite and the production build have not run since the admin changes and the rename. Expected outputs that contain
  the old name were renamed with the sources, so check golden tests.
- **Browser:** check the admin pages, popups, Subcategories, usage logs, English and Khmer, light and dark, mobile.
  After the rename run `docker compose build` and check every service starts.

## Still open
- Text stored in the database (tool descriptions, SEO titles, settings) may still say ShadowTools.
- Tool category lost bulk actions, CSV/Excel export, evidence import from the screen and the review panel; a failed
  test cannot be resolved from that list. Subcategories can no longer be moved to another parent from the screen.
- The admin "create tool" endpoint was removed (tools come from migrations) and unused OTP and mail code was deleted:
  confirm both.
- Unused `spring.mail` settings, mail dependency and `MAIL_*` variables; `getRecentTools` / `TOOLS_RECENT` in the
  frontend category code.
- Credentials that were once committed should be rotated, the admin password first.

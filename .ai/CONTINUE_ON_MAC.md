# Continue on the MacBook: platform-specific steps

Current state, verified results and open decisions are in `.ai/MEMORY.md`.

## Before `git pull` (by hand, once)
The update stops tracking `.env` and `data/migration/tool_all_data.tar.gz`, so pulling deletes unchanged local copies.
```bash
mkdir -p ~/tool_all-keep && cp .env data/migration/tool_all_data.tar.gz ~/tool_all-keep/
git pull
mkdir -p data/migration && cp ~/tool_all-keep/.env . && cp ~/tool_all-keep/tool_all_data.tar.gz data/migration/
```
In `.env` you may set `SITE_NAME="Learning Mode"`.

## After the folder rename
The app folder is now `learning-mode/`. Ignored local files (`node_modules`, `.env.local`, backend `data/`, `logs/`)
may still sit under an old `shadowtools/` folder: move what is needed, then delete the old folder.

## Mac checks
Java and backend tests are allowed here: `bash scripts/verify-mac.sh` (heavy jobs through `bash scripts/with-lock.sh`).
Browser runs only if the owner asks.

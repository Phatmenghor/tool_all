# How to test ShadowTools on another computer (Windows)

**Branch:** `test/full-tool-verification`
**Full results:** [test-suite/reports/FULL_VERIFICATION_REPORT.md](test-suite/reports/FULL_VERIFICATION_REPORT.md)

The last full run was on macOS, with everything in Docker. It tested 957 tools: **956 passed, 0 failed, 1 skipped** (`pdf-reader`, a viewer that only works in the browser). Use this guide to repeat that run on a Windows PC. Everything runs in Docker; you only install Git and Docker Desktop.

---

## 1. Install (one time)

1. **Git for Windows** (<https://git-scm.com/download/win>). It includes **Git Bash**, which the test script runs in.
2. **Docker Desktop** (<https://www.docker.com/products/docker-desktop/>), using the WSL 2 backend. Start it and wait until it says *Engine running*.
3. In Docker Desktop, open **Settings → Resources** and give it at least **6 GB memory** and **4 CPUs**. The worker alone is capped at 3 GB.

Nothing else is needed. Java, Maven, Node and Python all run inside containers.

## 2. Get the code

Open **Git Bash**:

```bash
git clone https://github.com/Phatmenghor/tool_all.git
```

```bash
cd tool_all && git checkout test/full-tool-verification
```

## 3. Configure `.env` (one time)

```bash
cp .env.example .env
```

Open `.env` in an editor and fill in every value with local test values. Never use production secrets here.

| Key | What to put |
|---|---|
| `DB_PASSWORD`, `REDIS_PASSWORD`, `IP_HASH_SALT` | any random string (`openssl rand -hex 16` in Git Bash) |
| `JWT_SECRET` | 64+ random characters (`openssl rand -hex 32`) |
| `WORKER_API_KEY` | 32+ random characters (`openssl rand -hex 24`) |
| `APP_ADMIN_EMAIL` / `APP_ADMIN_PASSWORD` | a local admin login of your choice |
| `PUBLIC_SITE_URL` | `http://localhost:3000` |
| `PUBLIC_API_URL` | `http://localhost:8081` |
| `INSTALL_LIBREOFFICE` | `1` (the Office-conversion tools need it) |

**No `D:` drive?** `docker-compose.windows.yml` stores data under `D:/Development/tool_all/data/...`. If this PC has no `D:` drive, change those three paths to something like `C:/Development/tool_all/data/...` before you start.

## 4. Start services and run all tests (one command)

In Git Bash, from the `tool_all` folder:

```bash
bash test-suite/run_docker_all.sh --fresh
```

This command does the following:
1. Starts **PostgreSQL**, **Redis**, the **worker** (with LibreOffice and FFmpeg) and the **backend** in Docker.
   - The first build takes 15–30 minutes. Later runs reuse the cached images.
2. Waits until the backend (`http://127.0.0.1:8081/actuator/health`) and the worker (`http://127.0.0.1:8090/health`) are healthy.
3. Checks that `WORKER_API_KEY` matches the running worker. If it doesn't, it stops early with a clear message.
4. Builds a small test-runner image and runs both suites inside it:
   - categories 1–19 (`run_claude_tests.py`);
   - categories 20–38 (`run_gemini_tests.py`).
   - Expect about 30–60 minutes in total.

Other modes:

| Command | Use it when |
|---|---|
| `bash test-suite/run_docker_all.sh` | Auto: reuses the services if they are already healthy, otherwise starts them |
| `bash test-suite/run_docker_all.sh --reuse` | Services are already running: don't rebuild, just test |
| `bash test-suite/run_docker_all.sh --reuse -- --only merge-pdf` | Test one tool quickly |

The script exits with code `0` when everything passes and `1` if any suite failed.

## 5. View the results

The reports are rewritten after each full run:

| File | Contains |
|---|---|
| `test-suite/reports/claude_report.md` | Categories 1–19: a table for each tool (PASS / FAIL / SKIP and the reason) |
| `test-suite/reports/gemini_report.md` | Categories 20–38: the same, plus the negative checks |
| `test-suite/reports/*_results.json` | The same data in machine-readable form |
| `test-suite/reports/FULL_VERIFICATION_REPORT.md` | The reference report from the Mac run (written by hand, not regenerated) |

Expected numbers: **claude 583 PASS / 0 FAIL / 1 SKIP** and **gemini 373 PASS / 0 FAIL / NEG_FAILS 0**.

## 6. Open the website (optional, to look at it in a browser)

```bash
docker compose -f docker-compose.yml -f docker-compose.windows.yml --profile full up -d --build frontend
```

Then open <http://localhost:3000>. The API is at <http://localhost:8081>.

## 7. Unit tests (optional, also in Docker)

**Backend** (97 tests):

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W)/shadowtools-backend":/app -w /app maven:3.9-eclipse-temurin-25 mvn -q -B test
```

**Frontend** (1,885 Vitest tests). The whole repo is mounted because the tests read `../test-pdfs`, and `node_modules` lives in a Docker volume:

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W)":/repo -v st-fe-node-modules:/repo/shadowtools-frontend/node_modules -w /repo/shadowtools-frontend node:24-bookworm sh -c "npm ci && npx vitest run"
```

**Worker** (2,180 tests). This uses the worker image built in step 4, and the whole repo is mounted because the catalog tests read `../shadowtools-backend`:

```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W)":/repo -w /repo/shadowtools-worker --entrypoint python $(docker compose -f docker-compose.yml -f docker-compose.windows.yml images -q worker | head -1) -m pytest -q tests
```

## 8. Stop everything

```bash
docker compose -f docker-compose.yml -f docker-compose.windows.yml --profile full down
```

Add `-v` only if you also want to delete the database volume.

## Troubleshooting

| Message | Fix |
|---|---|
| `Port 8081 or 8090 is in use but the service there is not healthy` | Another copy is running. Stop it (`docker ps`, then `docker stop <name>`) or use `--reuse` |
| `The worker on :8090 rejects this WORKER_API_KEY (HTTP 401)` | The worker started with a different key. Fix `.env`, then `docker compose ... up -d worker` |
| `Created .env from .env.example` | Fill in `.env` (step 3), then run again |
| Many `ConnectTimeout` errors | Docker Desktop is short on memory. Raise it (step 1) and re-run |
| Docker mount paths look like `C:\Program Files\Git\...` | Run from **Git Bash** using the commands above. The script already sets `MSYS_NO_PATHCONV` |

---

## Prompt for Gemini on the Windows PC

Open the `tool_all` folder in your agent and paste this:

```text
You are verifying the ShadowTools repo on this Windows PC. Branch: test/full-tool-verification.
Follow HOW_TO_TEST.md exactly. Everything must run in Docker; do not install Java/Node/Python on Windows.
1. Check git, Docker Desktop (docker info), and that `git branch --show-current` is test/full-tool-verification.
2. If .env is missing, create it from .env.example with fresh local-only random secrets (never print them).
   If there is no D: drive, fix the paths in docker-compose.windows.yml.
3. In Git Bash run: bash test-suite/run_docker_all.sh --fresh   (long-running; monitor the output).
4. When it finishes, read test-suite/reports/claude_report.md and gemini_report.md and compare with
   test-suite/reports/FULL_VERIFICATION_REPORT.md. Expected: claude 583 PASS / 0 FAIL / 1 SKIP (pdf-reader),
   gemini 373 PASS / 0 FAIL / NEG_FAILS 0.
5. Report: totals per suite, every FAIL with tool slug + reason, and any difference from the Mac run.
Rules: do not commit or push; do not print secrets; do not edit Flyway V1-V36; licences MIT/Apache-2.0/ISC/BSD only.
```

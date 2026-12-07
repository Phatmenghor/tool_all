# ShadowTools — Hor How Guide (Windows Setup & Antigravity Auto-Start Prompt)

This guide helps you set up and start the full **ShadowTools** project on your new **Windows 10/11** computer using either:
1. **The 1-click Antigravity Agent Prompt** (paste into Antigravity on your new Windows PC), OR
2. **Manual PowerShell steps** (also see [docs/WINDOWS_SETUP.md](docs/WINDOWS_SETUP.md)).

---

## Option 1 — Copy-Paste Prompt for Antigravity on Your New Windows PC

Clone the repository first, open the folder `tool_all` in **Antigravity** on Windows, and paste this exact prompt:

````markdown
You are setting up and starting the entire **ShadowTools** workspace on my new **Windows** computer (`tool_all`).

Do everything step by step, verify each service, and report clearly when all URLs are live.

### 1. Check Environment & Tools
Inspect what is installed on this Windows PC (`git`, `docker`, `java -version` (needs Java 25), `mvn -v`, `node -v`, `npm -v`, `python --version`, `psql`).
- Check if Docker Desktop is running (`docker info`).
- If any required runtime is missing (JDK 25, Maven, Node 20/22 LTS, Python 3.12+, Docker Desktop), tell me cleanly or install via `winget` only after checking what is missing.

### 2. Configure `.env` and Frontend `.env.local`
- If root `.env` does not exist, copy `.env.example` -> `.env` and populate clean local dev secrets (`DB_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET` 64+ chars, `WORKER_API_KEY` 32+ chars, `IP_HASH_SALT`, `APP_ADMIN_EMAIL=admin@shadowtools.local`, `APP_ADMIN_PASSWORD=Admin12345!`, `PUBLIC_SITE_URL=http://localhost:4000`, `PUBLIC_API_URL=http://localhost:8081`).
- If `shadowtools-frontend\.env.local` does not exist, copy `shadowtools-frontend\.env.example` -> `shadowtools-frontend\.env.local` and verify:
  - `NEXT_PUBLIC_API_BASE_URL=http://localhost:8081`
  - `BACKEND_API_URL=http://localhost:8081`
  - `NEXT_PUBLIC_SITE_URL=http://localhost:4000`
- Check `docker-compose.windows.yml`: if drive `D:` does not exist on this PC, adjust the `D:/Development/tool_all/data/...` volume paths (or create `./data/...` / `C:/Development/tool_all/data/...`) so Docker mounts cleanly.

### 3. Start PostgreSQL (5432), Redis (6379), and Python Worker (8090)
- Start `postgres`, `redis`, and `worker` with Docker Compose:
  `docker compose -f docker-compose.yml -f docker-compose.windows.yml up -d --build postgres redis worker`
  (If running Python Worker natively without Docker instead, create `shadowtools-worker\.venv`, install `requirements.txt`, and start `uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8090` with `WORKER_API_KEY`.)
- Wait for PostgreSQL and Redis containers to become healthy.

### 4. Restore Database Backup (`backups\shadowtools_latest.sql`)
- Restore `backups\shadowtools_latest.sql` into PostgreSQL `shadowtools` database (contains Flyway `V1–V34`, `957` curated tools, `62` PDF tools with `54 CLIENT_SIDE` + `8 SERVER_PYTHON`, bilingual EN/KH content, FAQs, and settings).
- Verify table count (`23` tables) and `flyway_schema_history` reaches version `34`.

### 5. Install Dependencies & Start Backend (8081) + Frontend (4000)
- Backend (`shadowtools-backend`): start `mvn spring-boot:run "-Dspring-boot.run.profiles=local"` with `DB_USERNAME` (`shadowtools` or `postgres`), `DB_PASSWORD`, `REDIS_PASSWORD` (matching `.env`), and `WORKER_API_KEY`.
- Frontend (`shadowtools-frontend`): run `npm ci` (ensuring `tesseract.js`, `pdfium.wasm`, etc. install cleanly) and start `npm run dev` on port `4000` (or `npm run build && npm run start`).

### 6. Smoke-Test Everything
Verify and report exact HTTP status codes for:
- Worker: `http://127.0.0.1:8090/health` (`200`)
- Backend: `http://127.0.0.1:8081/actuator/health` (`200`)
- Limits API: `http://127.0.0.1:8081/api/v1/public/limits` (`100 MB` / `400 MB` / `200 pages`)
- Frontend routes (`http://localhost:4000`, `/extract-pdf-images`, `/compress-pdf`, `/tools`, `/admin/tools`)
````

---

## Option 2 — Quick Manual Windows Commands (PowerShell)

```powershell
# 1. Clone repo & copy env files
git clone https://github.com/Phatmenghor/tool_all.git
cd tool_all
Copy-Item .env.example .env
Copy-Item shadowtools-frontend\.env.example shadowtools-frontend\.env.local

# 2. Start Postgres, Redis, and Worker (adjust D:\ in docker-compose.windows.yml if no D: drive)
docker compose -f docker-compose.yml -f docker-compose.windows.yml up -d --build postgres redis worker

# 3. Restore latest PostgreSQL backup
Get-Content .\backups\shadowtools_latest.sql -Raw | docker compose -f docker-compose.yml -f docker-compose.windows.yml exec -T postgres psql -U shadowtools -d shadowtools

# 4. Run Backend (Terminal 1)
cd shadowtools-backend
mvn spring-boot:run "-Dspring-boot.run.profiles=local"

# 5. Run Frontend (Terminal 2)
cd shadowtools-frontend
npm ci
npm run dev
```

Full detailed documentation: [docs/WINDOWS_SETUP.md](docs/WINDOWS_SETUP.md).

# ShadowTools — New Windows PC Setup & Database Restore Guide

This guide walks through setting up the full **ShadowTools** stack (PostgreSQL 16 + Redis 7 + Python Worker `8090` + Spring Boot Backend `8081` + Next.js Frontend `4000`) on a fresh Windows 10/11 machine, including restoring the database backup in `backups/shadowtools_latest.sql`.

---

## 1. Prerequisites to Install on Windows

| Software | Version | Notes |
|---|---|---|
| **Git for Windows** | Latest | Includes Git Bash (`git`) |
| **Docker Desktop** *(Recommended)* | Latest (WSL 2 backend) | Runs PostgreSQL 16, Redis 7, and the Python PDF Worker (`8090`) cleanly |
| **JDK (Java)** | **Java 25** (Eclipse Temurin / Oracle) | Set `JAVA_HOME` in Windows Environment Variables |
| **Apache Maven** | 3.9+ | Needed to run/test `shadowtools-backend` |
| **Node.js** | 20 LTS or 22 LTS | Includes `npm` for `shadowtools-frontend` |
| **Python** *(optional if not using Docker for worker)* | 3.12+ | Only needed if running `shadowtools-worker` directly on Windows |

> **Optional native binaries** (only if running `shadowtools-worker` natively without Docker and using the 15 `SERVER_PYTHON` tools):
> - **LibreOffice** (`soffice` for `word-to-pdf`, `excel-to-pdf`, `powerpoint-to-pdf`)
> - **Ghostscript** (`gswin64c` / `gs` for `pdf-to-pdfa`)
> - **Tesseract OCR** (`ocr-pdf`, with `eng` / `khm` language data)
> *(The **54 `CLIENT_SIDE` PDF tools** and all non-PDF client tools work 100% in the browser without any server binaries; only the **8 remaining `SERVER_PYTHON` PDF tools** use Python/LibreOffice/Ghostscript.)*

---

## 2. Clone Repository & Configure Environment Files

Open **PowerShell** in your projects folder (for example `C:\Projects\` or `D:\Development\`):

```powershell
git clone https://github.com/Phatmenghor/tool_all.git
cd tool_all

# Copy environment templates
Copy-Item .env.example .env
Copy-Item shadowtools-frontend\.env.example shadowtools-frontend\.env.local
```

### Edit Root `.env` (for Docker / Backend)
Open `.env` and fill in values for your machine:
- `DB_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET` (64+ chars), `WORKER_API_KEY` (32+ chars), `IP_HASH_SALT` (any random strings for local dev)
- `APP_ADMIN_EMAIL=admin@shadowtools.local`
- `APP_ADMIN_PASSWORD=Admin12345!`
- `PUBLIC_SITE_URL=http://localhost:4000`
- `PUBLIC_API_URL=http://localhost:8081`
- Optional Gmail SMTP (for real OTP emails; leave blank to log OTPs to console during local dev):
  - `MAIL_USERNAME=your-email@gmail.com`
  - `MAIL_PASSWORD=your-16-char-google-app-password`

### Check `shadowtools-frontend\.env.local`
Ensure it contains:
```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:8081
BACKEND_API_URL=http://localhost:8081
NEXT_PUBLIC_SITE_URL=http://localhost:4000
NEXT_PUBLIC_SITE_NAME=ShadowTools
NEXT_PUBLIC_GOOGLE_CLIENT_ID=5416525870-brt56kon1p2rgq5c3i1iddf2391684gn.apps.googleusercontent.com
```

---

## 3. Start PostgreSQL, Redis, and Python Worker

### Option A — Docker Desktop (Recommended)

> **Drive Letter Check (`docker-compose.windows.yml`):**
> `docker-compose.windows.yml` maps persistent data to `D:/Development/tool_all/data/...`. If your new PC only has a `C:` drive, edit those paths in `docker-compose.windows.yml` to `C:/Development/tool_all/data/...` (or `./data/...`) and create the folders before starting.

```powershell
# Start Postgres (5432), Redis (6379), and Python Worker (8090)
docker compose -f docker-compose.yml -f docker-compose.windows.yml up -d --build postgres redis worker
```

### Option B — Running Python Worker Natively on Windows (without Docker worker)
If you run Postgres + Redis locally (or via Docker) and want Python Worker directly on Windows:
```powershell
cd shadowtools-worker
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:WORKER_API_KEY = "local-dev-worker-key-0123456789abcdef-not-for-production"
python -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8090
```

---

## 4. Restore Database Backup (`backups\shadowtools_latest.sql`)

Wait until PostgreSQL is healthy, then restore the latest full backup (includes all Flyway migrations up to `V34`, all `957` tools, `62` PDF tools with `54 CLIENT_SIDE` / `8 SERVER_PYTHON`, bilingual English/Khmer content, FAQs, and settings):

### If PostgreSQL is running in Docker Compose:
```powershell
# From the repository root (tool_all)
Get-Content .\backups\shadowtools_latest.sql -Raw | docker compose -f docker-compose.yml -f docker-compose.windows.yml exec -T postgres psql -U shadowtools -d shadowtools
```

### If PostgreSQL is installed natively on Windows (or via standalone container):
```powershell
# Create database first if it doesn't exist
createdb -U postgres shadowtools

# Restore backup
psql -U postgres -d shadowtools -f .\backups\shadowtools_latest.sql
```

> **Note:** `backups\shadowtools_latest.sql` was exported with `--no-owner --no-privileges --clean --if-exists`, so it restores cleanly under either `postgres` or `shadowtools`.

---

## 5. Start Spring Boot Backend (`8081`) & Next.js Frontend (`4000`)

### Terminal 1 — Backend (`http://localhost:8081`)
You can run `scripts\run-backend.cmd` (edit `DB_USERNAME=postgres` if using default `postgres` user instead of `shadowtools`), or run directly in PowerShell:

```powershell
cd shadowtools-backend
$env:DB_USERNAME = "shadowtools"   # or "postgres" for native local Postgres
$env:DB_PASSWORD = "your_db_password"
$env:WORKER_API_KEY = "local-dev-worker-key-0123456789abcdef-not-for-production"
# Optional email SMTP:
# $env:MAIL_USERNAME = "your-email@gmail.com"
# $env:MAIL_PASSWORD = "your-google-app-password"

mvn spring-boot:run "-Dspring-boot.run.profiles=local"
```

### Terminal 2 — Frontend (`http://localhost:4000`)
```powershell
cd shadowtools-frontend
npm ci

# Option 1: Development mode (hot reload)
npm run dev

# Option 2: Production build (faster runtime)
# npm run build
# npm run start
```

> **Quick launcher scripts included in repo:**
> `scripts\run-backend.cmd` and `scripts\run-frontend.cmd` automate both terminals on Windows CMD.

---

## 6. Quick Verification Checklist

Once all services are running, test these URLs in your browser or PowerShell:

```powershell
Invoke-RestMethod http://localhost:8090/health          # Worker UP
Invoke-RestMethod http://localhost:8081/actuator/health # Backend UP
Invoke-RestMethod http://localhost:8081/api/v1/public/limits  # Should show 100 MB / 400 MB / 200 pages
```

Open in browser:
- Public site & tools: `http://localhost:4000`
- Client-side multi-file image extractor: `http://localhost:4000/extract-pdf-images`
- Server-side multi-file compressor (`100 MB` limit): `http://localhost:4000/compress-pdf`
- Admin dashboard: `http://localhost:4000/admin/tools`

---

## 7. Helpful File & Limit Summary

- **Latest database dump:** `backups\shadowtools_latest.sql`
- **Test PDFs (65 fixtures):** `test-pdfs\`
- **File size limits:**
  - Server-processed tools (`SERVER_PYTHON`): **100 MB** per file, **400 MB** batch total, **200** pages max (configured in `shadowtools-backend/src/main/resources/application.yaml` under `app.limits.*` and shared via `/api/v1/public/limits`)
  - Client-side browser tools (`CLIENT_SIDE`): **No file size limit**

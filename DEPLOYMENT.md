# ShadowTools – Deployment

## Services

| Service | Tech | Port | Exposed |
|---|---|---|---|
| frontend | Next.js 14 (standalone) | 3000 | yes |
| backend | Spring Boot (Java 25) | 8081 | yes (public API) |
| worker | FastAPI + PDF libraries (Python 3.14) | 8090 | **no** – internal network only |
| postgres | PostgreSQL 16 | 5432 | no |

The browser calls the backend directly (`NEXT_PUBLIC_API_BASE_URL`); server-side rendering calls it over the
internal network (`BACKEND_API_URL`). Only the backend talks to the worker, using `WORKER_API_KEY`.

## Quick start (Docker)

```bash
cp .env.example .env        # then replace every value (openssl rand -hex 32)
docker compose up -d --build
```

Open http://localhost:3000. The admin account is created from `APP_ADMIN_EMAIL` / `APP_ADMIN_PASSWORD`
on first start. The production profile refuses to start without `JWT_SECRET`, `WORKER_API_KEY` (32+ chars),
`IP_HASH_SALT`, `DB_*`, and the admin credentials – there are no secret defaults.

## Production notes

- Put a TLS reverse proxy in front. Set `PUBLIC_SITE_URL` (frontend origin; also used for CORS and the sitemap)
  and `PUBLIC_API_URL` (browser-facing API origin) to your real HTTPS URLs **before building**, because
  `NEXT_PUBLIC_*` values are baked into the frontend bundle. The proxy must set `X-Forwarded-For`; the backend
  uses `forward-headers-strategy: native` and ignores client-supplied headers otherwise (needed for correct
  per-IP quotas).
- Results are stored in the `shadowtools-results` volume and deleted automatically after
  `RESULT_TTL_MINUTES` (default 30). Uploads are never persisted by the backend.
- The worker runs with a read-only root filesystem, `tmpfs` for `/tmp`, no capabilities and a memory cap.
- Office → PDF tools (Word/Excel/PowerPoint) stay BLOCKED unless the worker image is built with
  `INSTALL_LIBREOFFICE=1`; the app reports them unavailable otherwise.
- Payments are **not** connected: checkout returns 501 and plan prices are placeholders. Plans are granted
  manually in the admin dashboard.
- Using the shared Postgres in `../infra/postgres` instead of the bundled one: remove the `postgres` service,
  run `../infra/postgres/create-db.sh shadowtools`, and set `DB_HOST`, `DB_USERNAME` and `DB_PASSWORD`
  on the backend accordingly.

## Without Docker (local development)

1. Postgres database `shadowtools` (see `../infra/postgres`).
2. Worker: `cd shadowtools-worker && python -m venv .venv && .venv/bin/pip install -r requirements.txt`, then
   `WORKER_API_KEY=<32+ chars> .venv/bin/python -m uvicorn app.main:create_app --factory --port 8090`.
3. Backend (JDK 25): `cd shadowtools-backend && mvn spring-boot:run -Dspring-boot.run.profiles=local`.
4. Frontend: `cd shadowtools-frontend && cp .env.example .env.local && npm ci && npm run dev`.

# Deployment

The provided setup targets a single host running Docker. It is a development setup; hardening for a public deployment
is listed under [Production checklist](#production-checklist).

## Containers

| File | Services |
|---|---|
| `services/postgres.yml`, `redis.yml`, `resource-storage.yml` | shared services; start these first (they create the `shadow-net` network) |
| `docker-compose.yml` | `backend`, `frontend`; profile `free-api`: `free-api`; profile `movie`: `movie-backend`, `movie-frontend` |

## Commands

| Command | Effect |
|---|---|
| `bash scripts/setup.sh` | full install: `.env`, volumes, databases, images, applications |
| `bash scripts/setup.sh install --all` | the same, including ShadowMovies |
| `bash scripts/setup.sh status` / `down` | status; stop everything (data is kept) |
| `bash scripts/deploy/up.sh services\|tools\|free-api\|movie\|all\|down` | start or rebuild one part (after the first install) |
| `bash scripts/services/postgres.sh [start\|stop\|restart\|logs\|status]` | one shared service; also `redis.sh`, `resource-storage.sh` |

The backend applies pending database migrations when it starts.

## Configuration

Copy `.env.example` to `.env` (`setup.sh` does this and generates secrets). `.env` is not committed.

| Variable | Purpose |
|---|---|
| `DB_USERNAME`, `DB_PASSWORD`, `REDIS_PASSWORD` | shared services |
| `JWT_SECRET` (64 characters or more), `IP_HASH_SALT` | backend security |
| `APP_ADMIN_EMAIL`, `APP_ADMIN_PASSWORD` | first administrator account |
| `PUBLIC_SITE_URL`, `PUBLIC_API_URL`, `MEDIA_PUBLIC_URL` | addresses used by browsers |
| `MAIL_*` | SMTP; without it, no email can be sent |
| `GOOGLE_CLIENT_ID` | optional Google sign-in |
| `TRUSTED_PROXIES`, `TRUSTED_PROXY_HOPS` | reverse proxy in front of the application |
| `STORAGE_*`, `MEDIA_KEY`, `SHADOWTOOLS_MEDIA_KEY` | image storage |
| `SWAGGER_ENABLED` | API explorer (off by default in production) |

`NEXT_PUBLIC_*` values are compiled into the frontend, so rebuild it after changing an address. To build behind a
proxy that inspects HTTPS, set `EXTRA_CA_FILE` to the root certificate.

## Backup and restore

```bash
bash scripts/db/backup.sh                      # Learning Mode database to data/backups/, newest 14 kept
bash scripts/db/restore.sh data/backups/<file>.sql   # replaces current data, asks first
```

These cover the `shadowtools` database only. Back up uploaded files with the export below.

## Moving to another computer

```bash
bash scripts/setup.sh export     # old computer: data/migration/tool_all_data.tar.gz
bash scripts/setup.sh install    # new computer, with the bundle in data/migration/
```

The bundle contains all databases, uploaded files and `.env`, **including passwords**. Transfer it privately; do not
publish it. Installing with a bundle replaces existing data without asking, after saving a copy in
`~/tool_all_backups`; use `--keep-data` to skip the restore.

## Production checklist

- Terminate HTTPS at a reverse proxy, forward `X-Forwarded-Proto`, and set the trusted proxy variables.
- Use new secrets; never reuse development values.
- Keep PostgreSQL, Redis, the backend and storage off the public network.
- Keep `SWAGGER_ENABLED=false` and restrict `/actuator`.
- Back up the databases and uploaded files together, and test a restore.

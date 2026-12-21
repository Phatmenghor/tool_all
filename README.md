# ShadowTools

Layout:

- `shadowtools-frontend`, `shadowtools-backend`, `shadowtools-worker`, `shadowtools-free-api` - the four projects. The Python worker renders PowerPoint slides to images with LibreOffice Impress
- `scripts/db/` - database backup and restore (schema comes from Flyway migrations in the backend; dumps go to `data/backups/`)
- `scripts/` - `db/`, `dev/` (local run), `deploy/`, `git/`, `pdf/`
- `testing/` - `images/`, `pdfs/`, `fixtures/` sample inputs
- `docs/` - setup, deployment, how to add a tool; `docs/prompts/` holds the AI task prompts
- `data/` - local Docker volumes (git-ignored, do not delete)

## Start and deploy

Configure the root environment using .env.example. From the repository root, run `docker compose up -d --build`. See [deployment](docs/DEPLOYMENT.md) and [Windows setup](docs/WINDOWS_SETUP.md) for environment settings.

## Test

Run `mvn -q -o test` in shadowtools-backend with the Maven dependencies cached. In shadowtools-frontend, install dependencies with `npm ci`, then run `npx tsc --noEmit -p .`, `npx vitest run` and `npm run build`.

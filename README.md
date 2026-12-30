# Learning Mode

A bilingual (English and Khmer) online tools website. Most tools run entirely in the visitor's browser; the server
holds the tool catalog, accounts, usage counts and the few features that need a backend (short links, public website
diagnostics, image uploads). The repository also contains ShadowMovies, a separate movie catalog application.

## Technology

| Area | Stack |
|---|---|
| Web frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 3, Redux Toolkit, Radix UI, Vitest |
| Backend services | Java 25, Spring Boot 3.5, Spring Security (JWT), JPA, Flyway, Maven |
| Data | PostgreSQL 16, Redis 7, file storage service for images |
| Delivery | Docker Compose |

## Repository structure

```
learning-mode/frontend/   website and all browser tool engines
learning-mode/backend/    main REST API and database migrations
learning-mode/free-api/   public practice REST API (optional)
learning-mode/testing/    sample files for manual and automated testing
movie/                  ShadowMovies backend and frontend (optional)
resource-storage/       image storage service shared by the applications
services/               Compose files for PostgreSQL, Redis and Resource Storage
docker-compose.yml      application containers
docker/                 test container image
scripts/                setup, deployment, database, test and maintenance scripts
docs/                   documentation
data/                   local data and backups
```

## Prerequisites

- Docker with Compose v2, with at least 6 GB of memory
- Git and a Bash shell (Git Bash on Windows), plus `curl`, `openssl`, `tar` and Node.js or Python 3
- For development outside Docker: Node.js 24, and Java 25 with Maven 3.9

## Quick start

```bash
git clone <repository-url> tool_all && cd tool_all
git checkout development
bash scripts/setup.sh
```

`setup.sh` creates `.env` with generated secrets, starts the shared services, creates the databases, then builds and
starts the applications. Read [Deployment](docs/DEPLOYMENT.md) first: if a data bundle is present, the script restores
it over existing data.

| Service | Address |
|---|---|
| Website | http://localhost:3000 |
| Backend API | http://localhost:8081 |
| Free API (optional) | http://localhost:8082 |
| Image storage | http://localhost:8390 |
| ShadowMovies (with `--all`) | http://localhost:3300 |

Afterwards:

```bash
bash scripts/setup.sh status          # health and addresses
bash scripts/deploy/up.sh tools       # rebuild and restart the website and API
bash scripts/deploy/up.sh down        # stop everything; data is kept
```

## Build and test

```bash
cd learning-mode/frontend && npm ci
npm run build

bash scripts/test-frontend.sh         # from the repository root: frontend tests in a Linux container
bash scripts/test-backend.sh          # backend tests (macOS or Linux only)
```

See [Development](docs/DEVELOPMENT.md) for running without Docker and [Testing](docs/TESTING.md) for all checks.

## Documentation

| Document | Content |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Components, request flow, tool families and known limits |
| [Development](docs/DEVELOPMENT.md) | Local setup, coding standards, adding a tool, UI components |
| [Deployment](docs/DEPLOYMENT.md) | Docker, configuration, backup, moving data |
| [API](docs/API.md) | REST endpoints and conventions |
| [Database](docs/DATABASE.md) | Schema, migrations, data rules |
| [Testing](docs/TESTING.md) | Test suites and verification scripts |
| [Security](docs/SECURITY.md) | Controls, known gaps, handling of secrets |

Component notes: [Free API](learning-mode/free-api/README.md), [Resource Storage](resource-storage/README.md),
[ShadowMovies](movie/README.md).

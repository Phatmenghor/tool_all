# ShadowTools Free REST API Playground

Local review build. Keep this service on loopback until the outstanding security, validation and infrastructure work in REPORT.md is complete.

The catalog adds one entry, `devt_050` in `cat_dev`. The website handles **/free-api** through the existing tool page. Its subpages are **docs**, **playground**, **my-keys** and **dashboard**. The existing admin shell hosts **/admin/free-api**. Hiding the listing in the catalog and turning off a module in Free API Management are separate operations.

## Local Git Bash

From the checkout, use Java 25, Maven 3.9, Python 3.11+ and the repository Node version. Install Maven dependencies in an approved environment before using offline mode.

```bash
cd /d/Development/tool_all
cd shadowtools-free-api
mvn -o -q package
python local.py --test
```

The test launcher uses a fresh H2 database with PostgreSQL compatibility on 127.0.0.1 port 18082. Run only against isolated test data. check.py changes quotas and maintenance and restores settings in a finally block. It calls verify.py, which creates test keys and records. The bridge token is generated per run. For interactive use, set FREE_BRIDGE in both backend processes to the same randomly generated value of at least 32 characters, and start the API with `python local.py`. The website backend must use `FREE_INTERNAL_URL=http://127.0.0.1:18082`. Use a separate test database for the website. No production account or provider is required.

```bash
curl -fsS http://127.0.0.1:18082/actuator/health
curl -fsS 'http://127.0.0.1:18082/api/v1/ecommerce/products?page=1&size=5&fields=id,name,price'
curl -fsS 'http://127.0.0.1:18082/api/v1/movie/movies/all?featured=true'
python snapshot.py --check
cd ../shadowtools-backend
mvn -o -q test
cd ../shadowtools-frontend
export NEXT_PUBLIC_FREE_API_URL=http://127.0.0.1:18082
export NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:18081
export BACKEND_API_URL=http://127.0.0.1:18081
node scripts/generate-client-manifest.mjs
node scripts/sync-client-option-specs.mjs
npx tsc --noEmit -p .
npx vitest run --pool=threads --maxWorkers=2 src/__tests__ src/tools
npm run build
npm run dev
```

The default website origin for the service is http://localhost:4000. Visit http://localhost:4000/free-api/docs?op=get_api_v1_ecommerce_products after starting the isolated website backend on 18081 and the frontend. Direct API calls use http://127.0.0.1:18082/api/v1. For manual PostgreSQL use, set the environment variables in .env.example and run `mvn spring-boot:run` on port 8082. The test-only H2 dependency is excluded from the runtime JAR.

## Data and access

- Guest reads expose selected synthetic resources. Public writes and private reads require X-API-Key. Each key identifies a separate sandbox. The key holder can operate as the sandbox administrator. A practice bearer token restricts access further. Practice registration issues ordinary users. Practice password recovery is a simulation available to the sandbox key holder.
- Website bearer tokens are accepted by the **website backend** for /api/v1/api-keys and /api/v1/admin/free-api. The bridge derives the account from SecurityUtils. Never send service credentials from a browser. Keep API keys on a trusted application server. The full key appears only on creation and regeneration.
- Key defaults are seven days with a maximum of 90. Expiry blocks access immediately. Cleanup removes personal rows, sessions, credentials and uploads. Reset and expiry are irreversible. Defaults are generated once in memory from counts.json. Private edits and re-encoded PNG files live in the separate database.
- inventory.py lists the method and route pairs and emits seed counts. Feature controllers implement the public API, including file uploads and binary media. The public springdoc endpoint is /v3/api-docs. Run snapshot.py after changing it and commit the generated frontend JSON. matrix.csv records observed successes by normalized route. A smoke success does not establish all semantics.
- media.py regenerates the original four-second sunrise clip using Pillow with WebP support. The Java image renderer uses local graphics. No external media or real payment operations are used.

## Compose and future deployment

The opt-in free-api profile uses the existing PostgreSQL container. Provision a separate shadowtools_free database owned by a dedicated shadowtools_free login with no cluster management privileges. Keep credentials outside source control. Use the existing PostgreSQL volume. No Redis client is used in this revision. The service stores counters in SQL. No reverse proxy configuration was found in the checkout. Deployment still needs a dedicated TLS host serving /api/v1 and /v3/api-docs, denying /internal, actuator and service headers from the internet. Keep website API routes unchanged. Route owner requests through the authenticated website bridge. Set FREE_ORIGIN to the exact HTTPS website origin and NEXT_PUBLIC_FREE_API_URL to the approved HTTPS API origin before building. Supply FREE_DB_PASSWORD and FREE_BRIDGE only to server processes. Do not deploy this review build.

```bash
cd /d/Development/tool_all
docker compose --profile free-api config --quiet
docker compose --profile free-api up -d --build free-api
docker compose --profile free-api ps
docker compose --profile free-api logs --tail=50 free-api
docker compose --profile free-api stop free-api
```

## Rollback

Stop the local review processes with Ctrl+C. The Compose stop command above preserves storage. With the original patch file and no further edits to feature lines, check and reverse just the patch.

```bash
cd /d/Development/tool_all
git apply --reverse --check "$PATCH" && git apply --reverse "$PATCH"
```

Hide the seeded listing in the admin catalog before rollback if it was loaded into a persistent database. No database drop or volume removal is needed.

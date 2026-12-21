# ShadowTools Free REST API Playground

This Spring Boot 3.5 module exposes 273 practice API operations. Guest reads expose selected synthetic records. Public writes and private reads use `X-API-Key` to select an isolated sandbox. Practice bearer tokens further restrict sandbox access. The website hosts the documentation and playground at `/free-api` and management at `/admin/free-api`.

## Local development

From this module directory, use Java 25, Maven 3.9 or later, and Python 3.11 or later. Offline Maven commands require a populated local cache.

```bash
mvn -o -q test
python3 local.py --check
```

The tests use in-memory H2. The helper starts the API on `127.0.0.1:18082` with a fresh H2 database, verifies the OpenAPI inventory and frontend snapshot, then stops. Run `python3 local.py` to keep the API running until Ctrl+C.

- Health is at `/actuator/health` and the OpenAPI document is at `/v3/api-docs`.
- `python3 inventory.py` prints operation and sample-data totals and regenerates `src/main/resources/counts.json`.
- `python3 snapshot.py --check` verifies the frontend contract against a running local API. Run `python3 snapshot.py` after an intentional contract change to regenerate it.
- For local website integration, set the same `FREE_BRIDGE` secret in both backends and point the website backend’s `FREE_INTERNAL_URL` to `http://127.0.0.1:18082`. The default website origin is `http://localhost:4000`.
- For local PostgreSQL, export the database settings from `.env.example` and run `mvn spring-boot:run`. The default port is 8082.

## Image storage

New image uploads are re-encoded to PNG and stored in Resource Storage. The database records the relative `media_url` and responses return the public URL. Uploads created before migration V4 can still be served from their stored bytes.

Configure `MEDIA_MIDDLEWARE_URL`, `MEDIA_PROJECT`, `MEDIA_KEY`, and `MEDIA_PUBLIC_URL` for uploads. Optional timeout settings are `MEDIA_CONNECT_TIMEOUT` and `MEDIA_READ_TIMEOUT`. Storage failures return 502 for invalid upstream responses or 503 when storage is unreachable or its key is missing.

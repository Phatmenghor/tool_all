# ShadowTools Free REST API Playground

This Spring Boot 3.5 module exposes 273 practice API operations. Guest reads expose selected synthetic records. Public writes and private reads use `X-API-Key` to select an isolated sandbox. Practice bearer tokens further restrict sandbox access. The website hosts the documentation and playground at `/free-api` and management at `/admin/free-api`.

## Local development

Use Java 25 and Maven 3.9 or later. From this module directory, run the tests against in-memory H2:

```bash
mvn test
```

For local PostgreSQL, export the database settings from `.env.example` and start the API:

```bash
mvn spring-boot:run
```

- Health is at `/actuator/health` and the OpenAPI document is at `/v3/api-docs`.
- For local website integration, set the same `FREE_BRIDGE` secret in both backends and point the website backend’s `FREE_INTERNAL_URL` to `http://127.0.0.1:8082`. CORS allows requests from any origin.

## Image storage

New image uploads are re-encoded to PNG and stored in Resource Storage. The database records the relative `media_url` and responses return the public URL. Uploads created before migration V4 can still be served from their stored bytes.

Configure `MEDIA_MIDDLEWARE_URL`, `MEDIA_PROJECT`, `MEDIA_KEY`, and `MEDIA_PUBLIC_URL` for uploads. Optional timeout settings are `MEDIA_CONNECT_TIMEOUT` and `MEDIA_READ_TIMEOUT`. Storage failures return 502 for invalid upstream responses or 503 when storage is unreachable or its key is missing.

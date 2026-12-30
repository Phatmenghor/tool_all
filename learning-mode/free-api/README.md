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

## Layout

Code is grouped by feature, each with the same layers as `learning-mode/backend`
(`controller`, `dto`, `mapper`, `models`, `repository`, `specification`, `service` + `service/impl`, `component`):

| Feature | What it holds |
|---|---|
| `auth` | API keys (retention, extend, regenerate, usage, statistics), practice users, roles |
| `ecommerce` | The 10 e-commerce resources and their extra routes, checkout, dashboard |
| `movie` | The 11 movie resources, discovery routes, dashboard |
| `sandbox` | The generic engine: per-key edits merged over the seed data, `/sandbox` routes |
| `media` | Files, random media, Resource Storage client |
| `quotas` | Per-route rate limits (`api-rate-limits.yml`) and per-key request statistics |
| `management` | Admin limits and listing |

Every CRUD resource extends `ResourceController` (seven routes: `/all`, paginated list, get, create, PUT, PATCH, delete),
so a new resource is one small model class plus a controller with its extra routes.

Per-key request statistics (`GET /api/v1/api-keys/{id}/statistics`, `GET /api/v1/sandbox/statistics`) count each request by day,
method, route and status in `request_stats`; the API key itself is never stored.

## API keys: the reference feature

`features/auth` shows the full layering the other features are moving towards:
`controller` (typed, `@Valid`, no try/catch) -> `service` + `service/impl` (rules only) -> `repository` (Spring Data JPA on the `boxes` table)
with `specification` (list filters), `mapper` (MapStruct), `dto/{request,response,filter}` (validation lives on the DTOs) and shared
components (`SecretGenerator`, `DigestHasher`, `ListResponder`, `TimeConstants`).
Errors go through `ApiException` and `ApiExceptionHandler`; validation failures answer `errors[{field,message}]`.
`shared/aop` times every service call and logs every controller call (method, path, status, duration), never arguments, headers or query strings.

# API

The backend serves JSON under `/api/v1` on port 8081. With the `local` and `dev` profiles, or `SWAGGER_ENABLED=true`,
the live specification is at `/v3/api-docs` and the explorer at `/swagger-ui.html`; treat it as authoritative.

## Conventions

- Envelope: `{ "success", "message", "data", "timestamp" }`.
- Authentication: `Authorization: Bearer <token>`. `/api/v1/public/**` and login, registration, refresh and Google
  sign-in are open; `/api/v1/admin/**` needs an administrator; everything else needs a signed-in user.
- Errors: `400` validation, `401` not signed in, `403` not allowed, `404` unknown, `409` conflict, `422` rule
  violation, `429` rate limited.
- Paging: `pageNo` (from 1), `pageSize`, `search`, `sortBy`, `sortDirection`.
- Language: `Accept-Language: kh` or `?lang=kh` for Khmer, otherwise English.
- Rate limits per route: `learning-mode/backend/src/main/resources/api-rate-limits.yml`.

## Endpoints

| Base path | Purpose | Detail |
|---|---|---|
| `/api/v1/auth`, `/auth/otp` | login, Google, register, refresh, logout, one-time codes | |
| `/api/v1/users`, `/account` | profile, password, favourites | |
| `/api/v1/public` | categories, tools, popular, recent, sitemap, settings | [Categories](api/categories.md) |
| `/api/v1/public/tool-usage` | usage tracking, popular, trending | [Tool usage](api/tool-usage.md) |
| `/api/v1/public/scan` | HTTP, TLS, DNS and RDAP checks | [Scanner](api/scan.md) |
| `/api/v1/public/short-links` | create, resolve and manage short links | |
| `/api/v1/public/feedback` | visitor feedback | |
| `/api/v1/files` | image upload and delete | |
| `/api/v1/admin/categories`, `/tools` | catalog administration and tool content | [Categories](api/categories.md) |
| `/api/v1/admin/users`, `/roles`, `/settings` | users, roles, site settings | |
| `/api/v1/admin/dashboard`, `/tool-usage`, `/tool-testing`, `/feedback`, `/verification` | statistics and operations | |

Health: `/actuator/health` (open). Other actuator endpoints need an administrator.

The [Free API](../learning-mode/free-api/README.md) and [Resource Storage](../resource-storage/README.md) document their
own endpoints.

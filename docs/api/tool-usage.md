# Tool usage API

One row is stored each time someone intentionally opens a tool. A row holds who (a signed-in user, or a salted hash for a guest), which tool, and when. It never holds a tool input, an uploaded file, a result, or an IP address.

Every response uses the usual envelope:

```json
{ "success": true, "message": "…", "data": { }, "timestamp": "2026-12-23T00:50:00.000+07:00" }
```

All new calls are `POST` with a JSON body. There are **no path variables and no query parameters**: ids, filters and options are body fields. Errors use the existing handler (`400` validation, `401` no token, `403` not an administrator, `404` unknown record).

Migration: `V54__tool_usage_logs.sql` (table `tool_usage_logs`; unique `open_id`; indexes tool+time, user+time, time).

---

## 1. Public

### `POST /api/v1/public/tool-usage/track`

Call once when a tool page is opened on purpose. No token needed; a token makes the row belong to the user. Always answers `200` (the tool must never fail because of tracking).

Request:

| field | type | notes |
|---|---|---|
| `toolSlug` | string, required | e.g. `merge-pdf`; any current or future tool |
| `openId` | string, required | 8-64 chars `A-Za-z0-9-`. Create **one random id per opening** (e.g. `crypto.randomUUID()`) and send the same id on every retry |
| `source` | `DIRECT`, `CATEGORY`, `SEARCH`, `SHARE`, `RELATED`, optional | where the click came from; default `DIRECT` |

Response `data`:

```json
{ "recorded": true, "reason": "RECORDED" }
```

`reason` is one of: `RECORDED`, `DUPLICATE` (same `openId` already stored: retry or race), `REPEAT` (same visitor opened the same tool again within 30 minutes: double click, double render or page refresh), `UNKNOWN_TOOL` (no such tool, or not open to visitors), `RATE_LIMITED` (more than 60 openings per minute from one visitor), `UNAVAILABLE` (storage problem; ignore).

Only `400` is returned for a malformed body (missing `toolSlug`, bad `openId`).

Rules:
- Admin tokens create **test rows** (`test: true`): kept for the admin console, never counted in public lists.
- Guests are told apart by `SHA-256(ip-hash-salt | ip)`; the address is not stored. Signed-in users store the user id and no guest key.
- Real (non-test) openings also bump the tool's own `useCount`.
- Suggested frontend use: fire once per page open from a `useEffect` guarded by a ref, with `navigator.sendBeacon` or `fetch(..., { keepalive: true })`, and ignore the result.

```bash
curl -X POST http://localhost:8081/api/v1/public/tool-usage/track \
  -H 'Content-Type: application/json' \
  -d '{"toolSlug":"merge-pdf","openId":"6f1c2f0e-4d0b-4c64-9d7e-6a0c2b1a9e11","source":"CATEGORY"}'
```

### `POST /api/v1/public/tool-usage/popular`

Tools opened the most in the last `days`. Test rows, deleted/hidden tools and disabled categories are left out. Cached for 60 seconds.

Request (the whole body is optional): `{ "days": 7, "limit": 10 }` (`days` 1-90, `limit` 1-50).

Response `data`: array, best first.

```json
[ { "rank": 1, "slug": "merge-pdf", "name": "Merge PDF", "categorySlug": "pdf-tools",
    "views": 41, "previousViews": 0, "growthPercent": null } ]
```

### `POST /api/v1/public/tool-usage/trending`

Same body and cache. Compares the last `days` with the `days` before them and returns tools whose views grew, ordered by growth in views. `previousViews` is the earlier window; `growthPercent` is `null` when the tool had no views before (new).

---

## 2. Admin (administrator only)

Base path `/api/v1/admin/tool-usage/`. Without a token: `401`. With a normal user: `403`.

Row shape (`ToolUsageLogResponse`):

```json
{ "id": "…", "toolId": "…", "toolSlug": "merge-pdf", "toolName": "Merge PDF", "categorySlug": "pdf-tools",
  "userId": null, "userEmail": null, "userName": null, "guest": true, "guestKey": "3fa9c1d2e8",
  "source": "DIRECT", "openId": "…", "occurredAt": "2026-12-23T00:40:11", "test": false,
  "createdAt": "…", "updatedAt": null }
```

`guestKey` is only the first 10 characters of the hash.

### `POST /create`
Body: `toolSlug` (required), `userId` (optional; empty = guest), `guestKey` (optional, guest only), `source` (default `MANUAL`), `occurredAt` (default now), `test` (default `false`). Returns the row, `201`. `404` for an unknown tool or user.

### `POST /get`
Body: `{ "id": "<uuid>" }`. Returns the row; `404` if missing or deleted.

### `POST /all`
Body is a filter (all fields optional; an empty body returns page 1):

| field | meaning |
|---|---|
| `search` | tool slug or name, user email or name (contains, case-insensitive) |
| `toolSlugs` | array of tool slugs (up to 300) |
| `categorySlug` | one category slug |
| `actor` | `REGISTERED` or `GUEST` |
| `userId` | one user |
| `source` | `DIRECT`, `CATEGORY`, `SEARCH`, `SHARE`, `RELATED`, `MANUAL` |
| `test` | `true` only test rows, `false` no test rows, empty both |
| `from`, `to` | opened at/after and at/before, ISO local date-time, e.g. `2026-12-01T00:00:00` |
| `pageNo` (1-based), `pageSize` (1-100, default 15) | paging |
| `sortBy` | `occurredAt` (default; `createdAt` means the same), `toolSlug`, `source`, `test`, `userEmail` |
| `sortDirection` | `ASC` or `DESC` (default) |

Any other `sortBy` is a `400`. Returns the usual page (`content`, `pageNo`, `pageSize`, `totalElements`, `totalPages`, `first`, `last`, `hasNext`, `hasPrevious`).

### `POST /update`
Body: `id` (required) plus any of `toolSlug`, `userId`, `clearUser` (true = make it a guest row), `guestKey`, `source`, `occurredAt`, `test`. Empty fields are left alone. Returns the row.

### `POST /delete`
Body: `{ "id": "<uuid>" }`. Soft delete; the row leaves every list and statistic and the tool's `useCount` is recalculated.

### `POST /delete-all`
Body: the same filter fields as `/all` plus `"confirm": true` (without it: `400`). Deletes every match, returns `{ "deleted": 12 }`. An empty filter deletes everything, so pass a filter.

### `POST /export`
Body: the filter fields of `/all` (paging and sort ignored) plus `maxRows` (1-50000, default 50000). Responds with a file, not the envelope: `Content-Type: text/csv;charset=UTF-8`, `Content-Disposition: attachment; filename="tool-usage-<yyyyMMdd-HHmmss>.csv"`, UTF-8 BOM, newest first, written in chunks of 1000 rows. Columns: `id, occurredAt, toolSlug, toolName, category, actor, userEmail, userName, guestKey, source, test, openId`. Cells starting with `= + - @` are prefixed with `'` so spreadsheets do not run them. Fetch it with a POST and save the blob.

### `POST /stats`
Body (optional): `days` (1-365, default 30), `limit` (1-50, default 10), `includeTest` (default `false`). Everything is computed from stored rows.

```json
{ "days": 30, "includeTest": false,
  "totalViews": 1204, "viewsToday": 31, "views7d": 260, "views30d": 903, "viewsInWindow": 903,
  "registeredViews": 211, "guestViews": 692, "uniqueUsers": 38, "uniqueGuests": 301, "testRecords": 17,
  "daily":    [ { "date": "2026-11-24", "registered": 3, "guest": 20, "total": 23 } ],
  "popular":  [ { "rank": 1, "slug": "merge-pdf", "name": "Merge PDF", "categorySlug": "pdf-tools", "views": 41, "previousViews": 0, "growthPercent": null } ],
  "trending": [ { "rank": 1, "slug": "json-formatter", "name": "JSON Formatter", "categorySlug": "json-tools", "views": 30, "previousViews": 12, "growthPercent": 150.0 } ],
  "categories": [ { "categorySlug": "pdf-tools", "views": 300 } ],
  "recent":   [ { "…": "the 10 latest rows, same shape as above" } ] }
```

Notes: `daily` has exactly `days` entries ending today (zero-filled). `totalViews` and `testRecords` cover all time. `uniqueUsers`/`uniqueGuests` are for the window. `recent` leaves out test rows unless `includeTest` is true.

---

## 3. Limits and security

- Route limits (per IP, `api-rate-limits.yml`): track 300/min, popular and trending 240/min, admin reads 240/min, admin writes 90/min, delete-all and export 20/min. Track also has a per-visitor soft limit of 60/min inside the service that answers `RATE_LIMITED` with a `200`.
- Redis keys (`usage:open:*`, `usage:repeat:*`, `usage:budget:*`) are best effort: if Redis is down tracking still works and the unique `open_id` column catches duplicates.
- Nothing about the tool's input, files or results is read or stored.

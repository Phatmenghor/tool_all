# Architecture

## System map

```
Browser --> Next.js frontend (:3000) --> Spring Boot backend (:8081) --> PostgreSQL
  |              (server rendering)          |--> Redis (cache, rate limits)
  |                                          |--> Resource Storage (:8390, images)
  tool engines run here                      |--> Free API (:8082, optional)

ShadowMovies (optional): movie/frontend (:3300) --> movie/backend (:8381)
```

PostgreSQL and Redis are shared by all applications (Docker network `shadow-net`); each application has its own
database (`shadowtools`, `shadowtools_free`, `movie`).

## How a tool works

1. A catalog row (`tool_definitions` plus `tool_translations`), added by a Flyway migration, holds the slug, category,
   strategy, engine code, option definition and page text.
2. The page `/<slug>` is server-rendered from `GET /api/v1/public/tools/<slug>`.
3. The shared workspace loads the matching engine lazily (`src/tools/registry.ts`).
4. The layout is inferred from the tool's options (`src/workspace/lib/infer.ts`): editor and output, form and result,
   or file batch. A family can register a custom screen.
5. Only the tool slug, time and visitor identity are recorded. Inputs, files and results stay in the browser unless
   the feature itself needs the server (short links, network scans, image uploads).

An engine implements the `ClientTool` contract in `src/tools/types.ts`: `run({ text, options, files, signal })`
returning text, HTML, JSON, files or statistics.

## Source layout

| Path (under `learning-mode/`) | Content |
|---|---|
| `frontend/src/app` | routes (public site, authentication, account, admin dashboard) |
| `frontend/src/features` | application features with their services and state |
| `frontend/src/components` | shared UI components |
| `frontend/src/tools` | tool engines (`client/<family>`), tool documentation, manifest |
| `frontend/src/workspace` | tool workspace, layouts and per-family screens |
| `frontend/src/i18n` | English and Khmer messages |
| `backend/src/main/java/com/shadowtools/features` | auth, masterdata (catalog, admin), usage, feedback, scanner, shortlink, settings, testing, verification, middleware (files, free API proxy) |
| `backend/src/main/resources/db/migration` | schema and catalog data |

## Catalog model

Categories form a three-level tree: category, subcategory, group. Every tool belongs to exactly one subcategory (and
optionally one group) and may be linked into other nodes without being duplicated. See [Database](DATABASE.md).

## Known limits of the browser tools

Each tool's own documentation tab states its limits. The general ones are:

| Family | Limits |
|---|---|
| All | Generators and analysers only: no tool executes commands or connects to a user's servers, clusters or databases. |
| API, HTTP, WebSocket, gRPC | Browser rules apply (CORS, forbidden headers, no raw sockets, no inbound requests); gRPC means gRPC-Web. |
| Color | APCA and CSS Color 5 features are experimental; vision-deficiency, CMYK and colour-temperature results are approximations. |
| Encoding | 2,000,000 input characters, 8 MiB pasted, 16 MiB files. Bzip2 and LZMA are decode-only. |
| Cryptography | Certificate checks do not cover revocation or hostname policy. Legacy algorithms are for compatibility and study. |
| JWT | A decoded token is not a verified token. Set an explicit algorithm, issuer, audience and time policy. |
| Identifiers | Generated business numbers and barcodes are test values, not registered or guaranteed unique. |
| YAML | 200,000 characters, 64 documents, depth 64; CI and Kubernetes validators are local structural checks. |
| SQL, Docker, Git, Cron | Output is not validated against a live engine or daemon; review before running it. |
| Documents | Some PDF exporters support Latin text only; use the HTML or Markdown export for Khmer. |

Khmer wording has not been reviewed by a native speaker.

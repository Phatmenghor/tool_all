# Resource Storage

Resource Storage is a Spring Boot service for uploading, processing, and delivering images. It builds its own JAR and Docker image and uses the PostgreSQL schema created by the Movie backend migrations. Flyway is disabled by default in Resource Storage. Provision that schema before running the service against a fresh database.

From the repository root, run `scripts/services/all.sh start` to start the shared services, or `scripts/services/resource-storage.sh start` if PostgreSQL is already running. `scripts/deploy/up.sh movie` also starts the Movie backend. The Resource Storage Compose service publishes port 8390 by default (`STORAGE_PORT`), and the Spring application listens on port 8081 by default (`SERVER_PORT`). When enabled, [Swagger UI](http://localhost:8390/swagger-ui/index.html) requires the admin login.

For a direct run, select `local` (the default), `dev`, or `prod` with `SPRING_PROFILES_ACTIVE`. The Compose service selects `prod` by default via `STORAGE_PROFILE`. All profiles read `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`. The local and dev defaults use database storage and enable Swagger. The prod defaults use file storage and disable Swagger. Set `MEDIA_STORAGE_MODE` or `SWAGGER_ENABLED` to override the profile defaults for a direct run.

## Project administration

The admin API and Swagger use HTTP Basic authentication with the configured admin username and password. Send `POST /api/v1/admin/media/projects` with JSON such as `{"name":"My App"}` to create a project. The response includes its generated code (for example, `my-app`) and `data.projectKey`. Store the key on the calling application's server.

| Operation | Endpoint |
| --- | --- |
| List projects with pagination | `GET /api/v1/admin/media/projects` |
| Get a project | `GET /api/v1/admin/media/projects/{id}` |
| Create a project | `POST /api/v1/admin/media/projects` |
| Update a project | `PUT /api/v1/admin/media/projects/{id}` |
| Soft-delete a project | `DELETE /api/v1/admin/media/projects/{id}` |
| Soft-delete all images for a project | `DELETE /api/v1/admin/media/projects/{id}/images` |

Project responses include `id`, `code`, `name`, `status`, `createdAt`, and the current `projectKey` when assigned. Updates accept `name`, `status` (`ACTIVE` or `INACTIVE`), and `regenerateKey`. Setting `regenerateKey` to true replaces the current key. A project must be active for its key to authorize writes. Soft-deleting a project retains its code, assets, and stored image bytes. Use the project UUID in admin routes.

For deployment bootstrap, set `STORAGE_BOOTSTRAP_PROJECT_KEY` and `MEDIA_PROJECT` (defaults to `movie`). The service upserts the configured project and key at startup. The bundled Compose service passes `MEDIA_KEY` as the bootstrap key.

## Media API

Send `X-Project-Key` on the three write routes. The service resolves the project before multipart parsing. Missing or invalid keys receive HTTP 403.

| Operation | Endpoint |
| --- | --- |
| Upload one size | `POST /api/v1/media/upload` |
| Upload one image in three sizes | `POST /api/v1/media/upload/multi` |
| Soft-delete one image under the current key | `DELETE /api/v1/media/{id}` |
| Read public image bytes | `GET /media/{project}/{YYYY-MM}/{id}` |

Both uploads accept one JPEG, PNG, or WebP image in the multipart `file` field and return HTTP 201. A single upload returns `data.url` for a JPEG that fits within 1600 px on its longest side. Set `variants=SMALL` for a 320 px version. A multi-size upload returns `data.urls` with `sm` (320 px JPEG), `md` (1600 px JPEG), and `o` (original bytes). JPEG derivatives preserve aspect ratio and avoid upscaling.

Resolve the returned relative URLs against the storage origin. Public reads default to medium. The `size` query accepts `small` or `sm`, `medium`, `md` or `large`, and `original` or `o`. A missing small or medium variant falls back to the main image. A missing original returns HTTP 404.

Single-image deletion returns HTTP 200 with the asset metadata, including its main variant byte count in `data.bytes`. Admin bulk deletion returns HTTP 200 with the number deleted in `data.queued` and their metadata in `data.items`. Both hide the affected assets from subsequent origin reads and retain their payloads.

In file mode, a stored asset has a folder at `{project}/{YYYY-MM}/{id}/` under `MEDIA_ROOT` with the available files `sm.jpg`, `md.jpg`, and `o`. Database mode stores one Base64 row per variant in `file_asset_base64`. PostgreSQL stores project identity in `media_projects` and asset metadata and variants in `file_assets` in both modes. In file mode, back up the database and storage volume together.

## ShadowMovies integration

The Movie backend authenticates its users and forwards approved media requests with its server-side project key. Set `MEDIA_MIDDLEWARE_URL` to the service URL and `MEDIA_KEY` to the key for Movie's project. The bundled Movie Compose backend uses `http://resource-storage:8081` on the shared network. Browsers need a reachable public URL for image reads. For a separate deployment, provision the schema and project and transfer existing assets and references before cutover.

## API errors

Failures include `success: false`, a readable `message`, and `data.errorCode`. Validation failures can also include `data.fields`. An image with corrupt stored Base64 returns HTTP 503 with `SERVICE_UNAVAILABLE`.

To reuse the error handler in another Spring Boot service, adapt the `exception` package and `shared/dto/ApiResponse.java`. Keep a single `@RestControllerAdvice` and override `errorCode` and `errorMessage` to customize codes or localize messages. Use `ApiException` for explicit codes or field details and the handler's `write` method for Spring Security responses. `ErrorPathController` applies the same JSON format to servlet error dispatches.

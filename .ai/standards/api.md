# API conventions

- Prefix `/api/v1/{public|admin|auth|...}`; `/api/v1/public/**` is open, everything else follows `SecurityConfig`.
- New endpoints: `POST` with a validated JSON body (`@Valid @RequestBody`), ids in the body, no path or query
  parameters. Some public reads accept `?lang=en|kh` as well as `Accept-Language`.
- Envelope `ApiResponse{success,message,data,timestamp}`; lists `PaginationResponse` with `pageNo` (from 1),
  `pageSize` (1-100), `search`, `sortBy`, `sortDirection` (`BaseFilterRequest`).
- Status: 400 validation, 401 no token, 403 not allowed, 404 unknown record, 409 conflict (stable code such as
  `SLUG_TAKEN`), 422 rule violated. Errors go through `exception/GlobalExceptionHandler`.
- Feature package: `controller, service, repository, models, dto, mapper, specification`.
- Database changes are new Flyway migrations (`resources/db/migration`, some in `java/db/migration`); never edit an
  applied one.
- Frontend: endpoint strings only in `features/<name>/services`, return `data`.
- Details: `docs/API.md`.

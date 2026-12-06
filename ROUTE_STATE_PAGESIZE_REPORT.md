# Implementation Report: Responsive Header, Page-Size Selector, Encrypted Route State

## Created
- `src/lib/route-state.ts`: synchronous encrypted URL state. Pure-TS SHA-256 / HMAC, HMAC-CTR keystream, random 8-byte nonce, 12-byte MAC tag, base64url. Key from `NEXT_PUBLIC_ROUTE_STATE_SECRET` with a built-in fallback. Defaults and empty values are stripped, so a default view has no `?q=`. Tampered or invalid tokens decode to `null`.
- `src/hooks/use-encrypted-route-state.ts`: reads `?q=` on the first render, writes changes with `router.replace(..., { scroll: false })`, and reports Back/Forward or pasted-link changes.
- Tests: `route-state.test.ts` (7), `data-table-pagesize.test.tsx` (8), `use-encrypted-route-state.test.tsx` (4).

## Modified
- `card-header-section.tsx`: toolbar is `flex min-w-0 flex-wrap items-end gap-3`. Search is `w-full sm:flex-1 sm:min-w-[240px] lg:max-w-[360px]`. Actions are `w-full lg:w-auto lg:ml-auto`, and the `customSelect` wrapper wraps.
- `custom-select.tsx`: `w-full sm:w-auto`, trigger `min-w-[140px]`.
- `customSelect` wrappers on users, tools, audit-logs and categories now use `flex flex-wrap items-end gap-2.5 w-full sm:w-auto`. Roles and settings have no filter selects.
- `dashboard-layout.tsx`: `<main>` has `min-w-0 max-w-full overflow-x-hidden`. The top navbar already shrinks (`min-w-0 flex-1`).
- `data-table.tsx`: new props `pageSize` (default 15), `pageSizeOptions` (default 5, 10, 15, 25, 50, 100) and `onPageSizeChange`. The selector shows only when `(totalElements ?? rows) >= 5` and the handler is provided. The bar is `flex-col sm:flex-row` and also shows "Showing x–y of N". Skeleton rows equal `pageSize`, and the `#` column is `(page-1)*pageSize + i + 1`. It uses a native `<select>`.
- `crud-factory.ts`: `BaseFilters` now includes `pageSize`, plus new `setPageSize` (resets `pageNo` to 1) and `hydrateFilters` reducers.
- `use-crud-list-page.ts`: rewritten around the encrypted state. Filters are restored before the first fetch and a restored search is used immediately. Search (after its debounce), every filter, page and page size sync to `?q=`. Every filter change re-fetches automatically, and it exposes `reload()`.
- `use-server-list.ts`: same encrypted state plus `pageSize` and `setPageSize`.
- Slices for users, audit and tool admin: `pageSize: 15`, exported default-filter constants, new actions.
- `pageSize` is sent in the request on users, tools and audit logs, and in `useServerList` for categories, roles and settings.
- Backend: `BaseFilterRequest` `@Max` and `PaginationUtils.MAX_PAGE_SIZE` changed from 101 to 100 (1..100).
- i18n: new `table.rowsPerPage`, `table.showing` and `table.page` in EN and KH.

## Pages on encrypted route state and page size
`/admin/users`, `/admin/tools`, `/admin/audit-logs` (Redux, via `useCrudListPage`) and `/admin/categories`, `/admin/roles`, `/admin/settings` (via `useServerList`).

Not done: the public `/tools` catalog search/filter sync and `/account/history`. I left them out because the spec made them optional ("if appropriate") and they use their own paging.

## Results
| Check | Result |
|---|---|
| `tsc --noEmit` | pass |
| vitest | 51 files / 491 tests pass |
| `npm run i18n:check` | pass (2589 keys) |
| `next build` | compiled successfully |
| Java (2 one-line edits) | no Maven here, please run `mvn test` |

Notes: set `NEXT_PUBLIC_ROUTE_STATE_SECRET` in production. The cipher hides values and blocks hand-editing but is not a security boundary, because the key ships in the browser bundle; the API still enforces authorization.

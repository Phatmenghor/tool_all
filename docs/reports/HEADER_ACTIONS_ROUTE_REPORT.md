# Implementation Report: Collapsible Filters, Search Button, Action-Click Route State

## Created
- `src/hooks/use-list-ui-state.ts`: shared persisted UI state (filters drawer, sort, open modal `create` / `edit` / `view` / `resetPassword` / `tab`) and `countActiveFilters`.
- `src/__tests__/card-header-section.test.tsx` (11 tests).

## Modified
- `card-header-section.tsx`:
  - Title on the left and the `New` button on the right of the top row (`flex flex-wrap items-center justify-between gap-4 pb-3 border-b`, button `h-10 px-5 gap-2 shrink-0`).
  - Search is now a `<form>` with a clear (x) button and a Search button. Enter or click calls `onSearchSubmit`.
  - New props: `onSearchSubmit`, `activeFilterCount`, `onClearFilters`, `filtersOpen`, `onFiltersOpenChange`.
  - Below `lg` there is a Filters toggle with a count badge and a Reset button, and a collapsible panel (`grid-cols-1 sm:grid-cols-2`). On `lg+` the filters sit inline with a "Clear filters" button. The filters render once, so there are no duplicate selects.
- `use-encrypted-route-state.ts`: option `legacyParams`, which removes old plain query params on the first write.
- `use-crud-list-page.ts` (rewritten):
  - Persists search, filters, page, page size, sort, filter drawer and the `create` / `edit` / `view` / `resetPassword` modal in `?q=`. Delete stays transient.
  - Restores state on F5, shared link and Back/Forward.
  - A `?q=` action whose row is not found is cleared once the list has loaded.
  - Returns `headerProps` (search submit commits at once with no debounce), `sortProps`, `ui`, `reload`, and a `sort` argument to `fetchList`.
- `use-server-list.ts`: same state, plus `commitSearch`, `clearFilters`, `idKey`, `openAction` / `closeAction`, `headerProps`, `sortProps`; sort is sent as `sortBy` / `sortDirection`.
- `data-table.tsx`: `sortField` on columns, and controlled view dialog via `viewKey` / `onViewKeyChange` (the eye is persisted in `?q=`).
- `users-table.tsx`: sortable User (displayName), Last login and Joined columns.
- `tools-explorer.tsx` and `account/history/page.tsx` (details below).
- EN and KH keys `common.filters`, `clearFilters`, `reset`, `clear`, `new`.
- Extended `route-state.test.ts` (action clicks, sort and drawer round-trip, closing a modal strips it) and `use-encrypted-route-state.test.tsx` (Back/Forward reopen and close, legacy params).

## Pages wired
- `/admin/users`: Search button, collapsible Role / Status / Sign-in filters with count and Clear, `create` / `edit` / `view` / `resetPassword`, page, page size, sort.
- `/admin/tools`: Search button, filters, `create` / `edit` / `view`, page, page size.
- `/admin/categories`: Search button, filter, `create` / `edit` / `view`, page, page size.
- `/admin/roles`: Search button, `create` / `edit` / `view`, page, page size.
- `/admin/audit-logs`: Search button, filters, `view`, page, page size.
- `/admin/settings`: Search button, `create` / `edit` / `view`, page, page size.
- `/tools`: Search button, category and group filter and page in `?q=`. Old `?q=word`, `?category=` and `?group=` links still work and are converted to the encrypted form on the first write.
- `/account/history`: page, page size and the view dialog in `?q=`. The history API has no search or filter, so none was added.

## Results
| Check | Result |
|---|---|
| `tsc --noEmit` | pass |
| vitest | 52 files / 506 tests pass |
| `npm run i18n:check` | pass (2594 keys) |
| `next build` | compiled successfully |

Notes: no backend changes in this task (sort uses the existing `sortBy` / `sortDirection` fields). Sorting is only enabled on the Users table, because the other endpoints use fixed sort fields. The Back/Forward and reopen-modal behaviour is covered by hook tests, not yet checked by hand in a browser.

/* useServerList: ONE hook for every admin list that is not kept in Redux. Search, filters, paging and sort are sent to the API
 * (nothing is filtered in the browser). Everything the user does lives in the encrypted ?q= token: search, filters, page,
 * page size, sort, the filter drawer and the open modal (create / edit / view). Search is debounced unless submitted. */
"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

// runs before paint in the browser, so a cached page replaces the loading state without a flash
const useBeforePaint = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import { fetchPagedList } from "@/features/common/services/paged-list.service";
import type { PagedData } from "@/features/common/store/models/paged";
import { SEARCH_DEBOUNCE_MS, useDebounce } from "@/utils/debounce/debounce";
import { filterParam } from "@/constants/filters";
import { useEncryptedRouteState } from "@/hooks/use-encrypted-route-state";
import { countActiveFilters, ROUTE_UI_DEFAULTS, useListUiState, type RouteUiState, type UiAction } from "@/hooks/use-list-ui-state";
import { useStore } from "react-redux";
import { useAppDispatch, useAppSelector, type RootState } from "@/redux/store";
import { listCacheActions } from "@/redux/store/list-cache-slice";
import { addToPage, clearPage, emptiesLaterPage, removeFromPage, updateInPage } from "@/lib/list-patch";

export type { PagedData };

interface Options<F extends Record<string, string>> {
  /** POST endpoint taking { search, pageNo, pageSize, ...filters } and returning a paged response. */
  endpoint: string;
  pageSize?: number;
  /** Initial filter values; "ALL" means "no filter". */
  filters?: F;
  /** Name of this table when several share one endpoint, so each keeps its own last view (default: the endpoint). */
  listId?: string;
  /** Field used to identify a row in ?q= (default "id"). */
  idKey?: string;
  /** Last step before a request: reshape the body (e.g. one picked value into an array field). Keep it a stable reference. */
  mapParams?: (params: Record<string, unknown>) => Record<string, unknown>;
  /** Monitoring data that grows on its own: always ask the server, even when coming back to the table. */
  live?: boolean;
}

type Base = { search: string; pageNo: number; pageSize: number };

export function useServerList<T, F extends Record<string, string> = Record<string, string>>({
  endpoint,
  pageSize: defaultPageSize = 15,
  filters: initialFilters,
  idKey = "id",
  mapParams,
  listId = endpoint,
  live = false,
}: Options<F>) {
  const defaults = useMemo(
    () =>
      ({ search: "", pageNo: 1, pageSize: defaultPageSize, ...(initialFilters ?? {}), ...ROUTE_UI_DEFAULTS }) as Base & F & RouteUiState,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults are read once on mount
    [],
  );
  const committed = useRef<string>("");
  const uiRef = useRef<ReturnType<typeof useListUiState> | null>(null);

  const split = (st: Base & F & RouteUiState) => {
    const { search, pageNo, pageSize, filtersOpen, sortKey, sortOrder, uiAction, uiActionId, ...rest } = st;
    return {
      base: { search, pageNo, pageSize },
      filters: { ...(initialFilters ?? {}), ...rest } as unknown as F,
      ui: { filtersOpen, sortKey, sortOrder, uiAction, uiActionId } as RouteUiState,
    };
  };

  const { initial, write } = useEncryptedRouteState(defaults, (st) => {
    const s = split(st);
    committed.current = s.base.search;
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    setSearchState(s.base.search);
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    setPageState({ page: s.base.pageNo, forSearch: s.base.search.trim() });
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    setPageSizeState(s.base.pageSize);
    // eslint-disable-next-line react-hooks/immutability -- setter/loop is used only from callbacks that run after render
    setFilters(s.filters);
    uiRef.current?.apply(s.ui);
  });
  const dispatch = useAppDispatch();
  const reduxStore = useStore<RootState>();
  // without ?q= (e.g. back from a detail page through a menu link) the table opens on its last view, kept in Redux
  const savedView = useAppSelector((s) => s.listCache.views[listId]) as (Base & F & RouteUiState) | undefined;
  const start = split((initial ?? (savedView ? { ...defaults, ...savedView } : defaults)) as Base & F & RouteUiState);
  // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
  if (committed.current === "" && start.base.search) committed.current = start.base.search;

  const [search, setSearchState] = useState(start.base.search);
  const [filters, setFilters] = useState<F>(start.filters);
  const [pageState, setPageState] = useState({ page: start.base.pageNo, forSearch: start.base.search.trim() });
  const [pageSize, setPageSizeState] = useState(start.base.pageSize);
  const [data, setData] = useState<PagedData<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const typed = useDebounce(search, SEARCH_DEBOUNCE_MS);
  // eslint-disable-next-line react-hooks/refs -- ref is read in an event/async handler, never to render
  const debounced = search === committed.current ? search : typed;
  const trimmed = debounced.trim();
  // the page returns to 1 only when the applied (debounced, trimmed) search changed: typing and reverting is a no-op
  const page = pageState.forSearch === trimmed ? pageState.page : 1;
  const setPage = (n: number) => setPageState({ page: n, forSearch: trimmed });
  const requestId = useRef(0);
  // the rows on screen and the request they answer, so a write can be patched into the cached page too
  const shown = useRef<{ key: string; data: PagedData<T> } | null>(null);

  const activeFilterCount = countActiveFilters(filters, initialFilters ?? {});
  const uiState = useListUiState(start.ui, activeFilterCount > 0);
  useLayoutEffect(() => {
    uiRef.current = uiState;
  });

  useEffect(() => {
    const view = { search: trimmed, pageNo: page, pageSize, ...filters, ...uiState.routeState } as Base & F & RouteUiState;
    write(view);
    dispatch(listCacheActions.storeView({ list: listId, view: view as unknown as Record<string, unknown> }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `write` changes with the route, and storing the view on every such change would loop; only the view itself triggers a write
  }, [trimmed, page, pageSize, filters, uiState.routeState]);

  const sortKey = JSON.stringify(uiState.sort ?? null);
  const params = useMemo(() => {
    const p: Record<string, unknown> = { search: trimmed, pageNo: page, pageSize };
    for (const [k, v] of Object.entries(filters)) p[k] = filterParam(v);
    if (uiState.sort) Object.assign(p, uiState.sort);
    return mapParams ? mapParams(p) : p;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sortKey` is the identity of uiState.sort; mapParams must be a stable reference (see Options)
  }, [trimmed, page, pageSize, filters, sortKey]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const page = await fetchPagedList<T>(endpoint, params);
      if (id === requestId.current) {
        const key = JSON.stringify([endpoint, params]);
        shown.current = { key, data: page };
        setData(page);
        dispatch(listCacheActions.storePage({ key, data: page }));
      }
    } catch {
      if (id === requestId.current) {
        shown.current = null;
        setData(null);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [endpoint, params, dispatch]);

  // strict dedupe: fetch only when the normalized request key differs from the last one sent; reload() always fetches
  const paramsKey = JSON.stringify([endpoint, params]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  useBeforePaint(() => {
    if (lastFetchedKeyRef.current === paramsKey) return;
    lastFetchedKeyRef.current = paramsKey;
    // same request as one already loaded (and no data write since): show it from Redux, no new request
    const cached = reduxStore.getState().listCache.pages[paramsKey];
    if (cached && !live) {
      requestId.current++;
      shown.current = { key: paramsKey, data: cached.data as PagedData<T> };
      setData(cached.data as PagedData<T>);
      setLoading(false);
      return;
    }
    load();
  }, [paramsKey, load]);

  const items = useMemo(() => data?.content ?? [], [data]);
  const rowId = useCallback((row: T) => String((row as Record<string, unknown>)[idKey] ?? ""), [idKey]);

  // a ?q= action pointing at a row that is not in the loaded list is dropped cleanly
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (!loadedOnce.current) {
      loadedOnce.current = true;
    }
    const { action, id } = uiState.ui;
    if ((action === "edit" || action === "view") && (!id || !items.some((r) => rowId(r) === id))) uiRef.current?.closeUi();
  }, [loading, items, uiState.ui, rowId]);

  // writes patch the loaded page: no request, no loading state. The write already dropped this table's cached pages,
  // so the patched one is stored again and coming back shows it
  const patch = (change: (d: PagedData<T>) => PagedData<T>) => {
    if (!shown.current) return;
    const next = { key: shown.current.key, data: change(shown.current.data) };
    shown.current = next;
    setData(next.data);
    dispatch(listCacheActions.storePage(next));
  };
  /** Put the row the create API returned first. */
  const addItem = (row: T) => patch((d) => addToPage(d, row, rowId));
  /** Replace a row with the one the update API returned. */
  const updateItem = (row: T) => patch((d) => updateInPage(d, row, rowId));
  /** Drop a deleted row; an emptied later page goes back one. */
  const removeItem = (id: string) => {
    patch((d) => removeFromPage(d, id, rowId));
    if (emptiesLaterPage(items.length, page)) setPage(page - 1);
  };
  /** Every row matching the filters was deleted. */
  const clearItems = () => patch((d) => clearPage<T, PagedData<T>>(d));

  const setSearch = (v: string) => setSearchState(v);
  const commitSearch = (v: string) => {
    committed.current = v;
    setSearchState(v);
  };
  const setPageSize = (n: number) => {
    setPageSizeState(n);
    setPage(1);
  };
  const setFilter = (key: keyof F, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const clearFilters = () => {
    setFilters({ ...(initialFilters ?? {}) } as F);
    setPage(1);
  };

  return {
    items,
    data,
    loading,
    page,
    setPage,
    pageSize,
    setPageSize,
    totalPages: data?.totalPages ?? 1,
    totalElements: data?.totalElements ?? 0,
    search,
    setSearch,
    commitSearch,
    filters,
    setFilter,
    clearFilters,
    reload: load,
    addItem,
    updateItem,
    removeItem,
    clearItems,
    /** The exact request body the list is using now (search, paging, filters, sort), e.g. for export or bulk delete. */
    params,
    ui: uiState.ui,
    openAction: uiState.setUi as (a: UiAction, id?: string) => void,
    closeAction: uiState.closeUi,
    rowId,
    /** Spread onto <CardHeaderSection />: search submit, filter count / clear and the persisted filter drawer. */
    headerProps: {
      onSearchSubmit: commitSearch,
      activeFilterCount,
      onClearFilters: clearFilters,
      filtersOpen: uiState.filtersOpen,
      onFiltersOpenChange: uiState.setFiltersOpen,
    },
    /** Spread onto <DataTableWithPagination />: persisted sort. */
    sortProps: { sortKey: uiState.sortKey, sortOrder: uiState.sortOrder, onSortChange: uiState.onSortChange },
  };
}

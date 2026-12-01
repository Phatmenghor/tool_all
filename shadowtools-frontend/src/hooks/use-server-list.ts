/* useServerList: ONE hook for every admin list. Search, filters and paging are sent to the API
 * (nothing is filtered in the browser). Search is debounced; changing search/filter returns to page 1. */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { axiosClientWithAuth } from "@/utils/axios";
import { useDebounce } from "@/utils/debounce/debounce";
import { filterParam } from "@/constants/filters";

export interface PagedData<T> {
  content: T[];
  pageNo: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

interface Options<F extends Record<string, string>> {
  /** POST endpoint taking { search, pageNo, pageSize, ...filters } and returning a paged response. */
  endpoint: string;
  pageSize?: number;
  /** Initial filter values; "ALL" means "no filter". */
  filters?: F;
}

export function useServerList<T, F extends Record<string, string> = Record<string, string>>({ endpoint, pageSize = 15, filters: initialFilters }: Options<F>) {
  const [search, setSearchState] = useState("");
  const [filters, setFilters] = useState<F>((initialFilters ?? {}) as F);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PagedData<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const debounced = useDebounce(search, 400);
  const requestId = useRef(0);

  const params = useMemo(() => {
    const p: Record<string, unknown> = { search: debounced.trim(), pageNo: page, pageSize };
    for (const [k, v] of Object.entries(filters)) p[k] = filterParam(v);
    return p;
  }, [debounced, page, pageSize, filters]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const res = await axiosClientWithAuth.post<{ data: PagedData<T> }>(endpoint, params);
      if (id === requestId.current) setData(res.data.data);
    } catch {
      if (id === requestId.current) setData(null);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [endpoint, params]);

  useEffect(() => {
    load();
  }, [load]);

  const setSearch = (v: string) => {
    setSearchState(v);
    setPage(1);
  };
  const setFilter = (key: keyof F, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  return {
    items: data?.content ?? [],
    data,
    loading,
    page,
    setPage,
    pageSize,
    totalPages: data?.totalPages ?? 1,
    totalElements: data?.totalElements ?? 0,
    search,
    setSearch,
    filters,
    setFilter,
    reload: load,
  };
}

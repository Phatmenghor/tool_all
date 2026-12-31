"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "@/hooks/use-latest";

export interface RemoteOption {
  value: string;
  label: string;
  description?: string;
}

export interface RemotePage {
  options: RemoteOption[];
  hasMore: boolean;
}

export type LoadRemoteOptions = (query: string, page: number, pageSize: number) => Promise<RemotePage>;

const SEARCH_DEBOUNCE_MS = 250;

/* Server-driven option list: page 0 loads when opened, typing searches (debounced, back to page 0), later pages append. Older responses are dropped. */
export function useRemoteOptions(load: LoadRemoteOptions, open: boolean, pageSize: number, initialLabels?: Record<string, string>) {
  const loadRef = useLatest(load);
  const [query, setQueryState] = useState("");
  const [applied, setApplied] = useState("");
  const [items, setItems] = useState<RemoteOption[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [labels, setLabels] = useState<Record<string, string>>(() => ({ ...initialLabels }));
  const stateRef = useRef({ page: 0, failed: 0, loading: false, hasMore: false, error: false });
  const requestId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const fetchPage = useCallback(
    (q: string, page: number) => {
      const id = ++requestId.current;
      const s = stateRef.current;
      s.loading = true;
      s.error = false;
      setLoading(true);
      setError(false);
      loadRef
        .current(q, page, pageSize)
        .then((res) => {
          if (id !== requestId.current) return;
          Object.assign(s, { page, loading: false, hasMore: res.hasMore });
          setItems((prev) => (page === 0 ? res.options : [...prev, ...res.options.filter((o) => !prev.some((p) => p.value === o.value))]));
          setLabels((prev) => ({ ...prev, ...Object.fromEntries(res.options.map((o) => [o.value, o.label])) }));
          setHasMore(res.hasMore);
          setLoading(false);
        })
        .catch(() => {
          if (id !== requestId.current) return;
          Object.assign(s, { loading: false, error: true, failed: page });
          setLoading(false);
          setError(true);
        });
    },
    [loadRef, pageSize],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starting a server request is the effect's job
    if (open) fetchPage(applied, 0);
  }, [open, applied, fetchPage]);

  const reset = useCallback(() => {
    requestId.current++;
    clearTimeout(timer.current);
    Object.assign(stateRef.current, { page: 0, failed: 0, loading: false, hasMore: false, error: false });
    setQueryState("");
    setApplied("");
    setItems([]);
    setHasMore(false);
    setLoading(false);
    setError(false);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const setQuery = useCallback((q: string) => {
    setQueryState(q);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setApplied(q.trim()), SEARCH_DEBOUNCE_MS);
  }, []);

  const loadMore = useCallback(() => {
    const s = stateRef.current;
    if (s.loading || s.error || !s.hasMore) return;
    fetchPage(applied, s.page + 1);
  }, [applied, fetchPage]);

  const retry = useCallback(() => {
    const s = stateRef.current;
    fetchPage(applied, s.failed);
  }, [applied, fetchPage]);

  return { labels, reset, query, setQuery, items, hasMore, loading, error, loadMore, retry };
}

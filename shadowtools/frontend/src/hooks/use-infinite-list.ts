/* Infinite lists: batched loading (one request in flight, stale responses dropped, deduplicated by id), restore of the
 * loaded batches and scroll position on Back / reload, and a scroll to the first result after a filter change. */
"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useLatest } from "@/hooks/use-latest";

export interface Batch<T> {
  items: T[];
  total: number;
  hasMore: boolean;
}

/** A backend page as a batch; an empty page always ends the list. */
export function toBatch<T>(page: { content: T[]; totalElements: number; totalPages: number }, pageNo: number): Batch<T> {
  return { items: page.content, total: page.totalElements, hasMore: pageNo < page.totalPages && page.content.length > 0 };
}

interface Loaded<T> extends Batch<T> {
  key: string;
  pages: number;
  failed: boolean;
}

/** Recently loaded lists, kept for the life of the tab so Back shows them again without requests. */
const loadedLists = new Map<string, Loaded<unknown>>();
const MAX_LISTS = 10;

/** `queryKey` must encode every input of `fetchPage`. `initial` is the server-rendered first batch. */
export function useInfiniteList<T extends { id: string | number }>({
  queryKey,
  fetchPage,
  initial,
}: {
  queryKey: string;
  fetchPage: (pageNo: number, signal: AbortSignal) => Promise<Batch<T>>;
  initial?: Batch<T> & { key: string };
}) {
  const [state, setState] = useState<Loaded<T>>(() =>
    initial ? { ...initial, pages: 1, failed: false } : { key: "", items: [], total: 0, hasMore: true, pages: 0, failed: false },
  );
  const [want, setWant] = useState({ key: queryKey, n: 1 });
  const fetchRef = useLatest(fetchPage);
  const current = state.key === queryKey;
  const wanted = want.key === queryKey ? want.n : 1;
  // 0 = nothing to load; it stays the same while a request is in flight, so that request is never repeated or cut off
  const nextPage = !current ? 1 : !state.failed && state.hasMore && state.pages < wanted ? state.pages + 1 : 0;

  useEffect(() => {
    if (!nextPage) return;
    const controller = new AbortController();
    fetchRef
      .current(nextPage, controller.signal)
      .then((batch) => {
        if (controller.signal.aborted) return;
        setState((prev) => {
          const before = prev.key === queryKey && nextPage > 1 ? prev.items : [];
          const seen = new Set(before.map((x) => x.id));
          const added = batch.items.filter((x) => !seen.has(x.id) && Boolean(seen.add(x.id)));
          return { key: queryKey, items: before.concat(added), total: batch.total, hasMore: batch.hasMore, pages: nextPage, failed: false };
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((prev) =>
          prev.key === queryKey
            ? { ...prev, failed: true }
            : { key: queryKey, items: [], total: 0, hasMore: true, pages: 0, failed: true },
        );
      });
    return () => controller.abort();
  }, [queryKey, nextPage, fetchRef]);

  useEffect(() => {
    if (!state.key || state.failed || state.pages === 0) return;
    loadedLists.delete(state.key);
    loadedLists.set(state.key, state);
    if (loadedLists.size > MAX_LISTS) loadedLists.delete(loadedLists.keys().next().value as string);
  }, [state]);

  const loadMore = () => {
    if (!current || !state.hasMore || state.failed) return;
    // never lowers the target of a restore that is still running
    setWant((prev) => ({ key: queryKey, n: Math.max(prev.key === queryKey ? prev.n : 1, state.pages + 1) }));
  };
  const retry = () => setState((prev) => ({ ...prev, failed: false }));
  /** Bring back `pages` batches of the list `key`: from memory when possible, otherwise requested one after another. */
  const restore = useCallback((key: string, pages: number) => {
    const hit = loadedLists.get(key) as Loaded<T> | undefined;
    if (hit) setState(hit);
    setWant({ key, n: pages });
  }, []);

  const failed = current && state.failed;
  return {
    items: current ? state.items : [],
    total: state.total,
    pages: current ? state.pages : 0,
    hasMore: current && state.hasMore,
    /** The current list has not answered yet. */
    loading: !current,
    loadingMore: current && state.pages > 0 && nextPage > 0,
    /** The first batch failed. */
    failed: failed && state.pages === 0,
    /** A later batch failed; loaded cards stay. */
    moreFailed: failed && state.pages > 0,
    loadMore,
    retry,
    restore,
  };
}

/* ---- Back / reload restore ---- */

const RESTORE_WINDOW_MS = 10_000;
const storageKey = (path: string) => `st:list:${path}`;

let popped: { path: string; at: number } | null = null;
let firstDocumentPath = typeof window === "undefined" ? "" : window.location.pathname;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    popped = { path: window.location.pathname, at: Date.now() };
  });
}

/** True when this list is being shown again by Back / Forward or a reload, not by a fresh visit. */
function cameBack(path: string): boolean {
  const viaHistory = popped?.path === path && Date.now() - popped.at < RESTORE_WINDOW_MS;
  const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  const viaReload = firstDocumentPath === path && (nav?.type === "reload" || nav?.type === "back_forward");
  popped = null;
  firstDocumentPath = "";
  return viaHistory || viaReload;
}

interface Snapshot<F> {
  sig: string;
  pages: number;
  y: number;
  filters: F;
}

/** Remembers filters (`filters`, identified by `sig`), batch count and scroll position of the list on this path. */
export function useListMemory<F>({
  sig,
  filters,
  pages,
  ended,
  ready,
  onRestore,
}: {
  sig: string;
  filters: F;
  pages: number;
  /** No further batch will arrive (end of list or error). */
  ended: boolean;
  /** The list for `sig` is on screen. */
  ready: boolean;
  onRestore: (snapshot: Snapshot<F>) => void;
}) {
  const path = useRef("");
  const target = useRef<Snapshot<F> | null>(null);
  const latest = useLatest({ sig, filters, pages });

  const save = useCallback(() => {
    if (target.current || !path.current || window.location.pathname !== path.current) return;
    try {
      sessionStorage.setItem(storageKey(path.current), JSON.stringify({ ...latest.current, y: window.scrollY }));
    } catch {
      /* storage blocked or full: Back then starts from the top */
    }
  }, [latest]);

  useLayoutEffect(() => {
    if (path.current) return;
    path.current = window.location.pathname;
    if (!cameBack(path.current)) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey(path.current)) ?? "null") as Snapshot<F> | null;
      if (!saved) return;
      target.current = saved;
      onRestore(saved);
    } catch {
      /* unreadable snapshot: ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once for the life of the list
  }, []);

  // a layout effect, so the listener is gone before the next page moves the scroll position
  useLayoutEffect(() => {
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [save]);

  useLayoutEffect(() => {
    save();
  }, [sig, pages, save]);

  // the visitor taking over, or a list that never arrives, cancels the restore
  useEffect(() => {
    const cancel = () => {
      target.current = null;
    };
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, cancel, { passive: true }));
    const timer = window.setTimeout(cancel, RESTORE_WINDOW_MS);
    return () => {
      events.forEach((e) => window.removeEventListener(e, cancel));
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const saved = target.current;
    if (!saved || !ready || saved.sig !== sig || (pages < saved.pages && !ended)) return;
    let frame = 0;
    let tries = 0;
    const scroll = () => {
      if (!target.current) return;
      window.scrollTo({ top: saved.y, behavior: "instant" });
      tries += 1;
      if (Math.abs(window.scrollY - saved.y) > 2 && tries < 30) frame = requestAnimationFrame(scroll);
      else target.current = null;
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [sig, pages, ended, ready]);
}

/** After a filter change, bring the start of the results into view if the visitor is below it. */
export function useScrollToResults(ref: RefObject<HTMLElement | null>, sig: string) {
  const previous = useRef(sig);
  useLayoutEffect(() => {
    if (previous.current === sig) return;
    previous.current = sig;
    const el = ref.current;
    if (el && window.scrollY > 0 && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, [ref, sig]);
}

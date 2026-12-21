import { afterEach, describe, expect, it, vi } from "vitest";
import reducer, { isFresh, listCacheActions, CACHE_TTL_MS } from "@/redux/store/list-cache-slice";

const empty = reducer(undefined, { type: "init" });

describe("list cache slice", () => {
  afterEach(() => vi.useRealTimers());

  it("stores pages and evicts the oldest beyond the limit", () => {
    vi.useFakeTimers();
    let state = empty;
    for (let i = 0; i < 45; i++) {
      vi.setSystemTime(i * 1000);
      state = reducer(state, listCacheActions.storePage({ key: "k" + i, data: i }));
    }
    const keys = Object.keys(state.pages);
    expect(keys).toHaveLength(40);
    expect(state.pages["k0"]).toBeUndefined();
    expect(state.pages["k44"].data).toBe(44);
  });

  it("invalidates data but keeps views", () => {
    let state = reducer(empty, listCacheActions.storePage({ key: "a", data: 1 }));
    state = reducer(state, listCacheActions.storeLastKey({ list: "users", key: "x" }));
    state = reducer(state, listCacheActions.storeView({ list: "users", view: { page: 2 } }));
    state = reducer(state, listCacheActions.invalidateAll());
    expect(state.pages).toEqual({});
    expect(state.lastKeys).toEqual({});
    expect(state.views.users).toEqual({ page: 2 });
  });

  it("treats entries older than the TTL as stale", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000_000);
    expect(isFresh(undefined)).toBe(false);
    expect(isFresh(Date.now() - 1000)).toBe(true);
    expect(isFresh(Date.now() - CACHE_TTL_MS)).toBe(false);
  });
});

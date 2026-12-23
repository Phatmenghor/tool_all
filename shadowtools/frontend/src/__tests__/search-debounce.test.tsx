import { act, renderHook } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/utils/axios", () => ({
  axiosClientWithAuth: { post: (...a: unknown[]) => post(...a) },
}));
vi.mock("@/hooks/use-encrypted-route-state", () => ({
  useEncryptedRouteState: (defaults: unknown) => ({ initial: defaults, write: () => {} }),
}));

import { useServerList } from "@/hooks/use-server-list";
import { reducers } from "@/redux/store/reducers";
import { listCacheActions } from "@/redux/store/list-cache-slice";

/** Each test gets its own Redux store, so the table cache never leaks between tests. */
const makeStore = () => configureStore({ reducer: reducers, middleware: (g) => g({ serializableCheck: false, immutableCheck: false }) });
const withStore = (store: ReturnType<typeof makeStore>) => {
  const Wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
  return Wrapper;
};
import { SEARCH_DEBOUNCE_MS } from "@/utils/debounce/debounce";

const ok = { data: { data: { content: [], pageNo: 1, pageSize: 15, totalElements: 0, totalPages: 1 } } };

async function mount(store = makeStore()) {
  post.mockResolvedValue(ok);
  const hook = renderHook(() => useServerList<{ id: string }>({ endpoint: "/x" }), { wrapper: withStore(store) });
  await act(async () => {
    await Promise.resolve();
  });
  post.mockClear();
  return hook;
}
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe("search debounce + dedupe", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    post.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("uses 600 ms", () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(600);
  });

  it("no call at 599 ms, one call at 600 ms", async () => {
    const { result } = await mount();
    act(() => result.current.setSearch("ann"));
    await tick(599);
    expect(post).toHaveBeenCalledTimes(0);
    await tick(1);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][1]).toMatchObject({ search: "ann" });
  });

  it("typing and reverting within 600 ms makes 0 calls", async () => {
    const { result } = await mount();
    act(() => result.current.setSearch("abc"));
    await tick(300);
    act(() => result.current.setSearch(""));
    await tick(1000);
    expect(post).toHaveBeenCalledTimes(0);
  });

  it("whitespace-only change makes 0 calls and keeps the page", async () => {
    const { result } = await mount();
    act(() => result.current.setSearch("ann"));
    await tick(600);
    act(() => result.current.setPage(3));
    await tick(0);
    post.mockClear();
    act(() => result.current.setSearch("ann   "));
    await tick(1000);
    expect(post).toHaveBeenCalledTimes(0);
    expect(result.current.page).toBe(3);
  });

  it("Enter with an unchanged search makes 0 calls; reload() always fetches", async () => {
    const { result } = await mount();
    act(() => result.current.setSearch("ann"));
    await tick(600);
    post.mockClear();
    act(() => result.current.commitSearch("ann"));
    await tick(50);
    expect(post).toHaveBeenCalledTimes(0);
    await act(async () => {
      await result.current.reload();
    });
    expect(post).toHaveBeenCalledTimes(1);
  });
  it("coming back to a table shows the cached page from Redux with no new request", async () => {
    const store = makeStore();
    const first = await mount(store);
    first.unmount();
    post.mockClear();
    renderHook(() => useServerList<{ id: string }>({ endpoint: "/x" }), { wrapper: withStore(store) });
    await act(async () => {
      await Promise.resolve();
    });
    expect(post).toHaveBeenCalledTimes(0);
  });

  it("a data write clears the cache, so the next visit loads fresh rows", async () => {
    const store = makeStore();
    const first = await mount(store);
    first.unmount();
    store.dispatch(listCacheActions.invalidateAll());
    post.mockClear();
    post.mockResolvedValue(ok);
    renderHook(() => useServerList<{ id: string }>({ endpoint: "/x" }), { wrapper: withStore(store) });
    await act(async () => {
      await Promise.resolve();
    });
    expect(post).toHaveBeenCalledTimes(1);
  });
});

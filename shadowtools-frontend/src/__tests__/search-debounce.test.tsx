import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/utils/axios", () => ({
  axiosClientWithAuth: { post: (...a: unknown[]) => post(...a) },
}));
vi.mock("@/hooks/use-encrypted-route-state", () => ({
  useEncryptedRouteState: (defaults: unknown) => ({ initial: defaults, write: () => {} }),
}));

import { useServerList } from "@/hooks/use-server-list";
import { SEARCH_DEBOUNCE_MS } from "@/utils/debounce/debounce";

const ok = { data: { data: { content: [], pageNo: 1, pageSize: 15, totalElements: 0, totalPages: 1 } } };

async function mount() {
  post.mockResolvedValue(ok);
  const hook = renderHook(() => useServerList<{ id: string }>({ endpoint: "/x" }));
  await act(async () => { await Promise.resolve(); });
  post.mockClear();
  return hook;
}
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("search debounce + dedupe", () => {
  beforeEach(() => { vi.useFakeTimers(); post.mockReset(); });
  afterEach(() => vi.useRealTimers());

  it("uses 600 ms", () => { expect(SEARCH_DEBOUNCE_MS).toBe(600); });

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
    await act(async () => { await result.current.reload(); });
    expect(post).toHaveBeenCalledTimes(1);
  });
});

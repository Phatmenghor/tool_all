/* Leaving an admin table and coming back: the loaded rows are shown with no new request. */
import { act, renderHook } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post: (...a: unknown[]) => post(...a) } }));
vi.mock("@/hooks/use-encrypted-route-state", () => ({
  useEncryptedRouteState: () => ({ initial: null, write: () => {} }),
}));

import { useServerList } from "@/hooks/use-server-list";
import { useCrudListPage } from "@/redux/store/use-crud-list-page";
import { reducers } from "@/redux/store/reducers";
import { listCacheActions } from "@/redux/store/list-cache-slice";
import { TOOL_DEFAULT_FILTERS, toolsActions, type ToolFilters } from "@/features/categories/tooladmin/store/slice/tooladmin-slices";
import { staleScopes } from "@/lib/data-change";

const makeStore = () => configureStore({ reducer: reducers, middleware: (g) => g({ serializableCheck: false, immutableCheck: false }) });
type Store = ReturnType<typeof makeStore>;
const withStore = (store: Store) => {
  const Wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
  return Wrapper;
};
const flush = () =>
  act(async () => {
    await Promise.resolve();
  });
/** What the store does after a successful write. */
const write = (store: Store, url: string) => store.dispatch(listCacheActions.invalidate(staleScopes(url)));

const fetchList = vi.fn();
async function openTools(store: Store) {
  const hook = renderHook(
    () => {
      const filters = store.getState().adminTools.filters;
      return useCrudListPage<{ id: string }, ToolFilters>({
        listId: "tools",
        filters,
        defaults: TOOL_DEFAULT_FILTERS,
        pagination: { currentPage: filters.pageNo },
        contentLength: 1,
        dispatch: store.dispatch as never,
        setPageNo: toolsActions.setPageNo,
        hydrateFilters: toolsActions.hydrateFilters,
        fetchList,
        itemLabel: (x) => x.id,
        entityName: "Tool",
      });
    },
    { wrapper: withStore(store) },
  );
  await flush();
  hook.rerender();
  await flush();
  return hook;
}

describe("coming back to a Redux table (useCrudListPage)", () => {
  beforeEach(() => fetchList.mockReset());

  /** Open, filter, go to page 3 and sort, then leave. */
  async function visit(store: Store) {
    const first = await openTools(store);
    act(() => void store.dispatch(toolsActions.setFilters({ status: "ACTIVE" })));
    first.rerender();
    act(() => first.result.current.handlePageChange(3));
    first.rerender();
    act(() => first.result.current.sortProps.onSortChange("name"));
    await flush();
    first.unmount();
    fetchList.mockClear();
  }

  it("sends no request and keeps page, filters and sort", async () => {
    const store = makeStore();
    await visit(store);
    const back = await openTools(store);
    expect(fetchList).not.toHaveBeenCalled();
    expect(store.getState().adminTools.filters).toEqual({ ...TOOL_DEFAULT_FILTERS, status: "ACTIVE", pageNo: 3 });
    expect(back.result.current.sort).toEqual({ sortBy: "name", sortDirection: "ASC" });
    expect(back.result.current.headerProps.activeFilterCount).toBe(1);
  });

  it("stays cached after writes the table patches itself, and fetches after ones it cannot", async () => {
    const store = makeStore();
    await visit(store);
    write(store, "/api/v1/admin/tools/t1/test-status");
    write(store, "/api/v1/admin/tools/t1");
    (await openTools(store)).unmount();
    expect(fetchList).not.toHaveBeenCalled();
    write(store, "/api/v1/admin/tools/t1/translations");
    await openTools(store);
    expect(fetchList).toHaveBeenCalledTimes(1);
  });

  it("fetches on a filter change and on reload()", async () => {
    const store = makeStore();
    await visit(store);
    const back = await openTools(store);
    act(() => void store.dispatch(toolsActions.setFilters({ status: "ALL" })));
    back.rerender();
    await flush();
    expect(fetchList).toHaveBeenCalledTimes(1);
    act(() => back.result.current.reload());
    await flush();
    expect(fetchList).toHaveBeenCalledTimes(2);
  });

  it("asks again after a failed load", async () => {
    const store = makeStore();
    fetchList.mockResolvedValue({ meta: { requestStatus: "rejected" } });
    (await openTools(store)).unmount();
    fetchList.mockClear();
    await openTools(store);
    expect(fetchList).toHaveBeenCalledTimes(1);
  });
});

const page = { data: { data: { content: [{ id: "a" }], pageNo: 1, pageSize: 15, totalElements: 1, totalPages: 1 } } };
async function openList(store: Store, live = false) {
  const hook = renderHook(() => useServerList<{ id: string; name?: string }>({ endpoint: "/api/v1/admin/roles/all", live }), {
    wrapper: withStore(store),
  });
  await flush();
  return hook;
}

describe("coming back to a server table (useServerList)", () => {
  beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue(page);
  });

  it("shows the row patched by a write, with no request, however long ago it loaded", async () => {
    const store = makeStore();
    const first = await openList(store);
    write(store, "/api/v1/admin/roles/a");
    act(() => first.result.current.updateItem({ id: "a", name: "New" }));
    first.unmount();
    post.mockClear();
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60 * 60 * 1000);
    const back = await openList(store);
    now.mockRestore();
    expect(post).not.toHaveBeenCalled();
    expect(back.result.current.items).toEqual([{ id: "a", name: "New" }]);
  });

  it("always loads a live table", async () => {
    const store = makeStore();
    (await openList(store, true)).unmount();
    await openList(store, true);
    expect(post).toHaveBeenCalledTimes(2);
  });
});

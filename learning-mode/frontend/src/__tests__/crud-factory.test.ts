import { describe, expect, it } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { createCrudSlice, PagedData } from "@/redux/store/crud-factory";
import { createApiThunk } from "@/utils/axios/apiWrapper";

interface Item {
  id: string;
  name: string;
}

const page = (items: Item[], extra: Partial<PagedData<Item>> = {}): PagedData<Item> => ({
  content: items,
  pageNo: 1,
  pageSize: 15,
  totalElements: items.length,
  totalPages: 1,
  first: true,
  last: true,
  hasNext: false,
  hasPrevious: false,
  ...extra,
});

function setup(initial: PagedData<Item> = page([{ id: "1", name: "one" }])) {
  const fetchAll = createApiThunk<PagedData<Item>, { search: string }>("t/fetchAll", async () => initial);
  const fetchById = createApiThunk<Item, string>("t/fetchById", async (id) => ({ id, name: `item-${id}` }));
  const create = createApiThunk<Item, { name: string }>("t/create", async (b) => ({ id: "new", name: b.name }));
  const update = createApiThunk<Item, Item>("t/update", async (b) => b);
  const remove = createApiThunk<Item, string>("t/remove", async (id) => ({ id, name: "" }));
  const failing = createApiThunk<Item, string>("t/failing", async () => {
    throw { response: { data: { message: "Genre name already exists" } } };
  });
  const slice = createCrudSlice<Item, { search: string; pageNo: number }>({
    name: "t",
    initialFilters: { search: "", pageNo: 1 },
    thunks: { fetchAll, fetchById, create, update, remove },
  });
  const store = configureStore({ reducer: { t: slice.reducer } });
  return { store, slice, fetchAll, fetchById, create, update, remove, failing };
}

describe("createCrudSlice", () => {
  it("starts loading and stores the first page", async () => {
    const { store, fetchAll } = setup();
    expect(store.getState().t.isLoading).toBe(true);
    await store.dispatch(fetchAll({ search: "" }));
    expect(store.getState().t.isLoading).toBe(false);
    expect(store.getState().t.data?.content).toHaveLength(1);
  });

  it("prepends created items and keeps totals consistent", async () => {
    const { store, fetchAll, create } = setup(page([{ id: "1", name: "one" }], { pageSize: 1 }));
    await store.dispatch(fetchAll({ search: "" }));
    await store.dispatch(create({ name: "two" }));
    const d = store.getState().t.data!;
    expect(d.content.map((i) => i.id)).toEqual(["new", "1"]);
    expect(d.totalElements).toBe(2);
    expect(d.totalPages).toBe(2);
  });

  it("merges updates into the list and selected item", async () => {
    const { store, fetchAll, update } = setup();
    await store.dispatch(fetchAll({ search: "" }));
    await store.dispatch(update({ id: "1", name: "renamed" }));
    expect(store.getState().t.data!.content[0].name).toBe("renamed");
    expect(store.getState().t.selected?.name).toBe("renamed");
  });

  it("removes deleted items and recomputes paging flags", async () => {
    const { store, fetchAll, remove } = setup(
      page(
        [
          { id: "1", name: "a" },
          { id: "2", name: "b" },
        ],
        { totalElements: 16, pageSize: 15, totalPages: 2, last: false, hasNext: true },
      ),
    );
    await store.dispatch(fetchAll({ search: "" }));
    await store.dispatch(remove("1"));
    const d = store.getState().t.data!;
    expect(d.content.map((i) => i.id)).toEqual(["2"]);
    expect(d.totalElements).toBe(15);
    expect(d.totalPages).toBe(1);
    expect(d.last).toBe(true);
    expect(d.hasNext).toBe(false);
  });

  it("never lets totals go negative or pages below 1", async () => {
    const { store, fetchAll, remove } = setup(page([], { totalElements: 0 }));
    await store.dispatch(fetchAll({ search: "" }));
    await store.dispatch(remove("ghost"));
    expect(store.getState().t.data!.totalElements).toBe(0);
    expect(store.getState().t.data!.totalPages).toBe(1);
  });

  it("tracks detail loading separately from list loading", async () => {
    const { store, fetchById } = setup();
    const p = store.dispatch(fetchById("9"));
    expect(store.getState().t.operations.isFetchingDetail).toBe(true);
    await p;
    expect(store.getState().t.operations.isFetchingDetail).toBe(false);
    expect(store.getState().t.selected?.name).toBe("item-9");
  });

  it("resets page to 1 when the search or filters change", () => {
    const { store, slice } = setup();
    store.dispatch(slice.actions.setPageNo(4));
    expect(store.getState().t.filters.pageNo).toBe(4);
    store.dispatch(slice.actions.setSearchFilter("matrix"));
    expect(store.getState().t.filters).toEqual({ search: "matrix", pageNo: 4 });
    store.dispatch(slice.actions.setPageNo(3));
    store.dispatch(slice.actions.setFilters({ search: "x" }));
    expect(store.getState().t.filters.pageNo).toBe(1);
  });
});

describe("createApiThunk", () => {
  it("surfaces the server's message on rejection", async () => {
    const { store, failing } = setup();
    const result = await store.dispatch(failing("x"));
    expect(failing.rejected.match(result)).toBe(true);
    expect(result.payload).toBe("Genre name already exists");
  });

  it("turns network problems and unknown errors into friendly messages", async () => {
    const a = createApiThunk<void, void>("x/a", async () => {
      throw new Error("Network Error");
    });
    const b = createApiThunk<void, void>("x/b", async () => {
      throw {};
    });
    const store = configureStore({ reducer: {} });
    expect((await store.dispatch(a())).payload).toBe("We can't reach the server right now. Please check your connection and try again.");
    expect((await store.dispatch(b())).payload).toBe("Something went wrong. Please try again.");
  });
});

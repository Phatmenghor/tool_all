import { describe, expect, it } from "vitest";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { createCrudSlice } from "@/redux/store/crud-factory";

type Item = { id: string; name: string };
const filters = { search: "", pageNo: 1, pageSize: 10 };
const thunk = <Arg, Ret>(type: string) =>
  createAsyncThunk<Ret, Arg>(type, async () => undefined as Ret);

const thunks = {
  fetchAll: thunk<void, unknown>("t/all"),
  fetchById: thunk<string, Item>("t/one"),
  create: thunk<Item, Item>("t/create"),
  update: thunk<Item, Item>("t/update"),
  remove: thunk<string, Item>("t/remove"),
};
const slice = createCrudSlice<Item, typeof filters>({ name: "t", initialFilters: filters, thunks });
const page = (content: Item[], total = content.length) => ({
  content,
  pageNo: 1,
  pageSize: 10,
  totalElements: total,
  totalPages: Math.ceil(total / 10),
  first: true,
  last: true,
  hasNext: false,
  hasPrevious: false,
});
const loaded = (content: Item[], total?: number) =>
  slice.reducer(undefined, { type: thunks.fetchAll.fulfilled.type, payload: page(content, total) });

describe("crud slice", () => {
  it("starts loading and stores fetched pages", () => {
    expect(slice.reducer(undefined, { type: "init" }).isLoading).toBe(true);
    const state = loaded([{ id: "1", name: "a" }]);
    expect(state.isLoading).toBe(false);
    expect(state.data?.content).toHaveLength(1);
  });

  it("records the error message when fetching fails", () => {
    const state = slice.reducer(undefined, { type: thunks.fetchAll.rejected.type, payload: "nope" });
    expect(state.error).toBe("nope");
    expect(state.isLoading).toBe(false);
  });

  it("goes back to page 1 when filters or page size change", () => {
    let state = slice.reducer(undefined, slice.actions.setPageNo(4));
    state = slice.reducer(state, slice.actions.setFilters({ search: "x" }));
    expect(state.filters).toMatchObject({ search: "x", pageNo: 1 });
    state = slice.reducer(slice.reducer(state, slice.actions.setPageNo(3)), slice.actions.setPageSize(25));
    expect(state.filters).toMatchObject({ pageSize: 25, pageNo: 1 });
  });

  it("hydrates filters from initial values plus overrides", () => {
    const state = slice.reducer(undefined, slice.actions.hydrateFilters({ search: "q" }));
    expect(state.filters).toEqual({ ...filters, search: "q" });
  });

  it("prepends created items and updates counts", () => {
    const state = slice.reducer(loaded([{ id: "1", name: "a" }]), {
      type: thunks.create.fulfilled.type,
      payload: { id: "2", name: "b" },
    });
    expect(state.data?.content.map((i) => i.id)).toEqual(["2", "1"]);
    expect(state.data?.totalElements).toBe(2);
  });

  it("merges updates into the matching row", () => {
    const state = slice.reducer(loaded([{ id: "1", name: "a" }]), {
      type: thunks.update.fulfilled.type,
      payload: { id: "1", name: "z" },
    });
    expect(state.data?.content[0].name).toBe("z");
    expect(state.selected?.name).toBe("z");
  });

  it("removes deleted rows and recomputes paging flags", () => {
    const state = slice.reducer(loaded([{ id: "1", name: "a" }, { id: "2", name: "b" }]), {
      type: thunks.remove.fulfilled.type,
      payload: { id: "1", name: "a" },
    });
    expect(state.data?.content.map((i) => i.id)).toEqual(["2"]);
    expect(state.data?.totalElements).toBe(1);
    expect(state.data?.last).toBe(true);
  });

  it("tracks operation flags", () => {
    const state = slice.reducer(undefined, { type: thunks.remove.pending.type });
    expect(state.operations.isDeleting).toBe(true);
    expect(slice.reducer(state, { type: thunks.remove.rejected.type, payload: "x" }).operations.isDeleting).toBe(false);
  });
});

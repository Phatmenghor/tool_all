import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { logout } from "@/features/auth/store/slice/auth-slice";
import { notifyDataChanged } from "@/lib/data-change";
import type { AppDispatch, RootState } from "@/redux/store";
import { reducers } from "@/redux/store/reducers";
import { loadAdminCategoryTree } from "../admin/hooks/use-admin-category-tree";
import { TREE } from "./fixtures";

const fetchTree = vi.hoisted(() => vi.fn());
vi.mock("../admin/services/categories-admin.service", () => ({ fetchAdminCategoryTree: fetchTree }));
const user = vi.hoisted(() => ({ id: "u1" }));
vi.mock("@/utils/local-storage/userInfo", () => ({
  getUserInfo: () => ({ user: { id: user.id } }),
  storeUserInfo: () => {},
  clearUserInfo: () => {},
}));

const setup = () => {
  const store = configureStore({ reducer: reducers });
  const load = () => loadAdminCategoryTree()(store.dispatch as AppDispatch, store.getState as () => RootState);
  /** Lets the running request finish; also moves the clock past the last write. */
  const settle = () => vi.advanceTimersByTimeAsync(10);
  return { store, load, settle };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  user.id = "u1";
  fetchTree.mockResolvedValue(TREE);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("admin category tree loading", () => {
  it("shares the running request and reuses the loaded tree", async () => {
    const { store, load, settle } = setup();
    await settle();
    load();
    load();
    await settle();
    load();
    expect(fetchTree).toHaveBeenCalledTimes(1);
    expect(store.getState().admin.tree).toEqual(TREE);
  });

  it("loads again after a category write, here or in another tab, and never only because time passed", async () => {
    const { load, settle } = setup();
    await settle();
    load();
    await settle();
    notifyDataChanged();
    await settle();
    load();
    expect(fetchTree).toHaveBeenCalledTimes(2);
    await settle();
    window.localStorage.setItem("st-data-changed-at", String(Date.now()));
    await settle();
    load();
    expect(fetchTree).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    load();
    notifyDataChanged("/api/v1/admin/tools/t1/test-status");
    await settle();
    load();
    expect(fetchTree).toHaveBeenCalledTimes(3);
    notifyDataChanged("/api/v1/admin/categories/update");
    await settle();
    load();
    expect(fetchTree).toHaveBeenCalledTimes(4);
  });

  it("does not trust an answer that a write overtook, nor let an older one replace a newer one", async () => {
    const { store, load, settle } = setup();
    await settle();
    let answerOld: (v: unknown) => void = () => {};
    fetchTree.mockReturnValueOnce(new Promise((r) => (answerOld = r)));
    load();
    await settle();
    notifyDataChanged();
    await settle();
    load();
    await settle();
    answerOld([]);
    await settle();
    expect(fetchTree).toHaveBeenCalledTimes(2);
    expect(store.getState().admin.tree).toEqual(TREE);
  });

  it("retries a failed load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { store, load, settle } = setup();
    await settle();
    fetchTree.mockRejectedValueOnce(new Error("offline"));
    load();
    await settle();
    load();
    await settle();
    expect(fetchTree).toHaveBeenCalledTimes(2);
    expect(store.getState().admin.tree).toEqual(TREE);
  });

  it("forgets the tree on logout and never shows it to another user", async () => {
    const { store, load, settle } = setup();
    await settle();
    load();
    await settle();
    store.dispatch(logout());
    expect(store.getState().admin.tree).toEqual([]);
    load();
    await settle();
    expect(fetchTree).toHaveBeenCalledTimes(2);

    user.id = "u2";
    load();
    expect(store.getState().admin.tree).toEqual([]);
    expect(fetchTree).toHaveBeenCalledTimes(3);
  });
});

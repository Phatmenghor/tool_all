import { describe, expect, it, vi } from "vitest";
import { isDataWrite, notifyDataChanged, onDataChanged } from "@/lib/data-change";

describe("isDataWrite", () => {
  it("ignores reads", () => {
    expect(isDataWrite("get", "/api/v1/x")).toBe(false);
    expect(isDataWrite(undefined, "/api/v1/x")).toBe(false);
    expect(isDataWrite("HEAD", "/x")).toBe(false);
  });
  it("ignores paged list queries and auth calls", () => {
    expect(isDataWrite("post", "/api/v1/admin/users/all")).toBe(false);
    expect(isDataWrite("post", "/api/v1/admin/users/search?x=1")).toBe(false);
    expect(isDataWrite("post", "/api/v1/auth/login")).toBe(false);
    expect(isDataWrite("post", "/api/v1/public/jobs/run")).toBe(false);
  });
  it("treats other writes as changes", () => {
    expect(isDataWrite("post", "/api/v1/admin/users")).toBe(true);
    expect(isDataWrite("DELETE", "/api/v1/admin/users/3")).toBe(true);
  });
});

describe("data change signal", () => {
  it("notifies listeners, survives a throwing one and unsubscribes", () => {
    const ok = vi.fn();
    const off1 = onDataChanged(() => {
      throw new Error("boom");
    });
    const off2 = onDataChanged(ok);
    notifyDataChanged();
    expect(ok).toHaveBeenCalledTimes(1);
    off1();
    off2();
    notifyDataChanged();
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

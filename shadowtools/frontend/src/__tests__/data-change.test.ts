import { describe, expect, it, vi } from "vitest";
import { isDataWrite, notifyDataChanged, onDataChanged } from "@/lib/data-change";

describe("data-change signal", () => {
  it("treats writes as changes, but not list queries, sign-in or tool runs", () => {
    expect(isDataWrite("put", "/api/v1/admin/tools/1")).toBe(true);
    expect(isDataWrite("delete", "/api/v1/admin/roles/1")).toBe(true);
    expect(isDataWrite("post", "/api/v1/admin/settings")).toBe(true);
    expect(isDataWrite("post", "/api/v1/admin/tools/all")).toBe(false);
    expect(isDataWrite("get", "/api/v1/admin/tools/1")).toBe(false);
    expect(isDataWrite("post", "/api/v1/auth/login")).toBe(false);
    expect(isDataWrite("post", "/api/v1/public/jobs")).toBe(false);
  });

  it("notifies every listener until it unsubscribes", () => {
    const fn = vi.fn();
    const off = onDataChanged(fn);
    notifyDataChanged();
    off();
    notifyDataChanged();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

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
    // usage: reads that are POSTs, and the public track call, never drop the cached admin lists
    for (const read of ["get", "stats", "export", "all"]) expect(isDataWrite("post", `/api/v1/admin/tool-usage/${read}`)).toBe(false);
    expect(isDataWrite("post", "/api/v1/public/tool-usage/track")).toBe(false);
    expect(isDataWrite("post", "/api/v1/public/tool-usage/popular")).toBe(false);
    for (const write of ["create", "update", "delete", "delete-all"])
      expect(isDataWrite("post", `/api/v1/admin/tool-usage/${write}`)).toBe(true);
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

import { describe, expect, it } from "vitest";
import { decodeRouteState, encodeRouteState, stateKey, stripDefaults } from "@/lib/route-state";

const defaults = { search: "", pageNo: 1, pageSize: 15, role: "ALL", status: "ALL", authProvider: "ALL" };
const full = {
  search: "ann@example.com",
  pageNo: 3,
  pageSize: 50,
  role: "ADMIN",
  status: "ACTIVE",
  authProvider: "GOOGLE",
  sortKey: "createdAt",
  sortOrder: "desc",
};

describe("route state", () => {
  it("round-trips search, filters, page, page size and sort", () => {
    const token = encodeRouteState(full, defaults);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeRouteState(token)).toEqual(full);
  });

  it("round-trips unicode (Khmer) searches", () => {
    const s = { search: "ឯកសារ pdf ✓", pageNo: 2 };
    expect(decodeRouteState(encodeRouteState(s, defaults))).toEqual(s);
  });

  it("never shows plaintext values in the token", () => {
    const token = encodeRouteState(full, defaults);
    for (const v of ["ann@example.com", "ann", "ADMIN", "GOOGLE", "ACTIVE", "pageNo", "pageSize", "search"]) expect(token).not.toContain(v);
    const raw = atob(token.replace(/-/g, "+").replace(/_/g, "/"));
    expect(raw).not.toContain("ann@example.com");
  });

  it("uses a different nonce for every encode", () => {
    const a = encodeRouteState(full, defaults);
    const b = encodeRouteState(full, defaults);
    expect(a).not.toBe(b);
    expect(decodeRouteState(a)).toEqual(decodeRouteState(b));
  });

  it("rejects tampered, truncated, foreign and garbage tokens (returns null, never throws)", () => {
    const token = encodeRouteState(full, defaults);
    const flipped = token.slice(0, 20) + (token[20] === "A" ? "B" : "A") + token.slice(21);
    expect(decodeRouteState(flipped)).toBeNull();
    expect(decodeRouteState(token.slice(0, token.length - 6))).toBeNull();
    expect(decodeRouteState(token + "xx")).toBeNull();
    expect(decodeRouteState("not-a-token")).toBeNull();
    expect(decodeRouteState("%%%")).toBeNull();
    expect(decodeRouteState(btoa(JSON.stringify(full)))).toBeNull(); // legacy plaintext
    expect(decodeRouteState("")).toBeNull();
    expect(decodeRouteState(null)).toBeNull();
    expect(decodeRouteState("A".repeat(5000))).toBeNull();
  });

  it("strips default and empty values, so a default view has no token", () => {
    expect(encodeRouteState(defaults, defaults)).toBe("");
    expect(encodeRouteState({ ...defaults, search: "", extra: undefined, tags: [] }, defaults)).toBe("");
    expect(stripDefaults({ ...defaults, pageNo: 2 }, defaults)).toEqual({ pageNo: 2 });
    expect(decodeRouteState(encodeRouteState({ ...defaults, pageSize: 25 }, defaults))).toEqual({ pageSize: 25 });
  });

  it("stateKey ignores key order and defaults", () => {
    expect(stateKey({ pageNo: 2, role: "ADMIN" }, defaults)).toBe(stateKey({ role: "ADMIN", pageNo: 2, status: "ALL" }, defaults));
    expect(stateKey(defaults, defaults)).toBe(stateKey({}, defaults));
  });

  it("round-trips action clicks (create / edit / view / resetPassword), sort and the filter drawer", () => {
    const base = { ...defaults, filtersOpen: false };
    for (const a of [
      { uiAction: "create" },
      { uiAction: "edit", uiActionId: "11111111-2222-3333-4444-555555555555" },
      { uiAction: "view", uiActionId: "abc-1" },
      { uiAction: "resetPassword", uiActionId: "u-9" },
      { filtersOpen: true, sortKey: "createdAt", sortOrder: "desc" },
    ]) {
      const state = { ...base, ...a };
      const token = encodeRouteState(state, base);
      expect(decodeRouteState(token)).toEqual(a);
      expect(token).not.toContain("resetPassword");
      expect(token).not.toContain("u-9");
    }
  });

  it("closing a modal (no action keys) strips it from the token", () => {
    const open = { ...defaults, pageNo: 2, uiAction: "edit", uiActionId: "x" };
    const closed = { ...defaults, pageNo: 2, uiAction: undefined, uiActionId: undefined };
    expect(decodeRouteState(encodeRouteState(open, defaults))).toEqual({ pageNo: 2, uiAction: "edit", uiActionId: "x" });
    expect(decodeRouteState(encodeRouteState(closed, defaults))).toEqual({ pageNo: 2 });
  });
});

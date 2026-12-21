import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decodeRouteState,
  encodeRouteState,
  stateKey,
  stripDefaults,
} from "@/lib/route-state";

describe("stripDefaults / stateKey", () => {
  it("drops empty values and defaults", () => {
    expect(
      stripDefaults({ a: "", b: [], c: 1, d: 2, e: null }, { d: 2 }),
    ).toEqual({ c: 1 });
  });

  it("builds a key independent of property order", () => {
    expect(stateKey({ a: 1, b: 2 })).toBe(stateKey({ b: 2, a: 1 }));
    expect(stateKey({ a: 1 }, { a: 1 })).toBe("[]");
  });
});

describe("encode / decode route state", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("returns an empty token for the default view", () => {
    expect(encodeRouteState({ a: "" })).toBe("");
    expect(store.size).toBe(0);
  });

  it("round-trips a non-default state through an opaque key", () => {
    const token = encodeRouteState({ search: "dune", page: 1 }, { page: 1 });
    expect(token).toMatch(/^[a-f0-9-]{36}$/);
    expect(decodeRouteState(token)).toEqual({ search: "dune" });
  });

  it("rejects malformed or unknown tokens", () => {
    expect(decodeRouteState("nope")).toBeNull();
    expect(decodeRouteState(null)).toBeNull();
    expect(decodeRouteState("00000000-0000-0000-0000-000000000000")).toBeNull();
  });
});

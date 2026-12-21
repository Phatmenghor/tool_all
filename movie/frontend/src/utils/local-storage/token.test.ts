import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, getToken, hasAuthSession, storeToken } from "@/utils/local-storage/token";

describe("token store", () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
    clearToken();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the token in memory and only a marker in storage", () => {
    storeToken("secret");
    expect(getToken()).toBe("secret");
    expect([...data.values()]).toEqual(["1"]);
    expect(hasAuthSession()).toBe(true);
  });

  it("clears both", () => {
    storeToken("secret");
    clearToken();
    expect(getToken()).toBeUndefined();
    expect(hasAuthSession()).toBe(false);
  });

  it("survives disabled storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    storeToken("t");
    expect(hasAuthSession()).toBe(true);
    clearToken();
    expect(hasAuthSession()).toBe(false);
  });
});

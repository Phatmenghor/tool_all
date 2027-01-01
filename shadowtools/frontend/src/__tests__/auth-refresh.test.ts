import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";

vi.mock("sonner", () => ({ toast: { message: vi.fn(), error: vi.fn(), success: vi.fn() } }));

import { clearToken, getRefreshToken, getToken, hasAuthSession, storeRefreshToken, storeToken } from "@/utils/local-storage/token";
import { clearUserInfo, getUserInfo, storeUserInfo } from "@/utils/local-storage/userInfo";
import { AUTH_REFRESHED_EVENT, axiosClient, axiosClientWithAuth, refreshAuthSession } from "@/utils/axios";

function ensureMemoryLocalStorage() {
  if (typeof window.localStorage?.clear === "function") return;
  const mem = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
      setItem: (k: string, v: string) => {
        mem.set(k, String(v));
      },
      removeItem: (k: string) => {
        mem.delete(k);
      },
      clear: () => {
        mem.clear();
      },
      key: (i: number) => Array.from(mem.keys())[i] ?? null,
      get length() {
        return mem.size;
      },
    },
  });
}

function resetBrowserAuth() {
  ensureMemoryLocalStorage();
  clearToken();
  clearUserInfo();
  document.cookie = "st-auth-token=; path=/; max-age=0";
  document.cookie = "st-refresh-token=; path=/; max-age=0";
  document.cookie = "st-user-info=; path=/; max-age=0";
  window.localStorage.clear();
}

describe("persistent token cookies and auto-refresh", () => {
  beforeAll(() => {
    ensureMemoryLocalStorage();
  });

  beforeEach(() => {
    resetBrowserAuth();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    resetBrowserAuth();
    axiosClientWithAuth.defaults.adapter = undefined;
  });

  it("persists access/refresh tokens and detects refresh-only sessions", () => {
    expect(hasAuthSession()).toBe(false);

    storeToken("access-1", 86400);
    storeRefreshToken("refresh-1", 604800);
    expect(getToken()).toBe("access-1");
    expect(getRefreshToken()).toBe("refresh-1");
    expect(hasAuthSession()).toBe(true);

    // Simulate access cookie expiring while refresh cookie still exists
    document.cookie = "st-auth-token=; path=/; max-age=0";
    expect(getToken()).toBeUndefined();
    expect(hasAuthSession()).toBe(true);
  });

  it("stores user info in localStorage instead of exceeding cookie limits", () => {
    const session = {
      accessToken: "acc",
      refreshToken: "ref",
      tokenType: "Bearer",
      expiresIn: 86400,
      user: { id: "u1", email: "a@b.c", fullName: "Admin", role: "ADMIN", status: "ACTIVE" as const, createdAt: "2026-12-05" },
    };
    storeUserInfo(session);
    expect(getUserInfo()?.user.email).toBe("a@b.c");
    expect(document.cookie).not.toContain("st-user-info=");
    expect(getRefreshToken()).toBe("ref");
  });

  it.each([false, true])("shares one rotation across concurrent 401s (late response: %s)", async (late) => {
    const claims = btoa(JSON.stringify({ sid: "shared-session" }));
    const expired = `header.${claims}.expired`;
    const fresh = `header.${claims}.fresh`;
    storeToken(expired);
    storeRefreshToken("valid-refresh");

    const refreshedSession = {
      accessToken: fresh,
      refreshToken: "fresh-refresh",
      tokenType: "Bearer",
      expiresIn: 86400,
      user: { id: "u1", email: "admin@test.local", fullName: "Admin", role: "ADMIN", status: "ACTIVE" as const, createdAt: "2026-12-05" },
    };

    const refreshSpy = vi.spyOn(axios, "post").mockResolvedValue({ data: { data: refreshedSession } });
    const onRefreshed = vi.fn();
    window.addEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
    const rotated = new Promise<void>((resolve) => window.addEventListener(AUTH_REFRESHED_EVENT, () => resolve(), { once: true }));

    let apiAttempts = 0;
    axiosClientWithAuth.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      apiAttempts += 1;
      const auth = config.headers?.Authorization ?? config.headers?.get?.("Authorization");
      if (auth === `Bearer ${expired}`) {
        if (late && config.url === "/api/v1/admin/users/all") await rotated;
        throw new AxiosError(
          "Unauthorized",
          "401",
          config,
          {},
          { status: 401, statusText: "Unauthorized", headers: new AxiosHeaders(), config, data: { success: false } },
        );
      }
      return {
        status: 200,
        statusText: "OK",
        headers: new AxiosHeaders(),
        config,
        data: { ok: true, usedAuth: auth },
      };
    };

    const [r1, r2] = await Promise.all([
      axiosClientWithAuth.get("/api/v1/users/profile"),
      axiosClientWithAuth.post("/api/v1/admin/users/all", {}),
    ]);

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy).toHaveBeenCalledWith(
      expect.stringContaining("/api/v1/auth/refresh"),
      { refreshToken: "valid-refresh" },
      expect.any(Object),
    );
    expect(apiAttempts).toBe(4); // 2 initial 401s + 2 retried 200s
    expect(r1.data).toEqual({ ok: true, usedAuth: `Bearer ${fresh}` });
    expect(r2.data).toEqual({ ok: true, usedAuth: `Bearer ${fresh}` });
    expect(getToken()).toBe(fresh);
    expect(getRefreshToken()).toBe("fresh-refresh");
    expect(onRefreshed).toHaveBeenCalledTimes(1);

    window.removeEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
  });

  it("reuses a rotation completed in another tab while waiting for the lock", async () => {
    storeToken("expired-access");
    storeRefreshToken("initial-refresh");
    const rotated = {
      accessToken: "rotated-access",
      refreshToken: "rotated-refresh",
      tokenType: "Bearer",
      expiresIn: 86400,
      user: { id: "u1", email: "admin@test.local", fullName: "Admin", role: "ADMIN", status: "ACTIVE" as const, createdAt: "2026-12-05" },
    };
    const previousLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        async request(_name: string, callback: () => unknown) {
          storeToken(rotated.accessToken);
          storeRefreshToken(rotated.refreshToken);
          storeUserInfo(rotated);
          return callback();
        },
      },
    });
    const refreshSpy = vi.spyOn(axios, "post");
    try {
      await expect(refreshAuthSession()).resolves.toEqual(rotated);
      expect(refreshSpy).not.toHaveBeenCalled();
    } finally {
      if (previousLocks) Object.defineProperty(navigator, "locks", previousLocks);
      else Reflect.deleteProperty(navigator, "locks");
    }
  });

  it("refreshes an expired session before retrying logout", async () => {
    storeRefreshToken("valid-refresh");
    const session = {
      accessToken: "fresh-access",
      refreshToken: "fresh-refresh",
      tokenType: "Bearer",
      expiresIn: 86400,
      user: { id: "u1", email: "admin@test.local", fullName: "Admin", role: "ADMIN", status: "ACTIVE" as const, createdAt: "2026-12-05" },
    };
    const refreshSpy = vi.spyOn(axios, "post").mockResolvedValue({ data: { data: session } });
    const authorize = vi.fn((config: InternalAxiosRequestConfig) => {
      if (config.headers.get("Authorization") !== "Bearer fresh-access") {
        throw new AxiosError(
          "Unauthorized",
          "401",
          config,
          {},
          { status: 401, statusText: "Unauthorized", headers: new AxiosHeaders(), config, data: { success: false } },
        );
      }
      return Promise.resolve({ status: 200, statusText: "OK", headers: new AxiosHeaders(), config, data: {} });
    });
    axiosClientWithAuth.defaults.adapter = authorize;

    await expect(axiosClientWithAuth.post("/api/v1/auth/logout")).resolves.toMatchObject({ status: 200 });
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(authorize).toHaveBeenCalledTimes(2);
  });

  async function unauthorized(config: InternalAxiosRequestConfig): Promise<never> {
    throw new AxiosError(
      "Unauthorized",
      "401",
      config,
      {},
      {
        status: 401,
        statusText: "Unauthorized",
        headers: new AxiosHeaders(),
        config,
        data: { success: false },
      },
    );
  }

  it.each(["login", "google"])("keeps the current session after a failed %s", async (path) => {
    storeToken("current");
    storeRefreshToken("valid");
    const refresh = vi.spyOn(axios, "post");
    await expect(axiosClient.post(`/api/v1/auth/${path}`, {}, { adapter: unauthorized })).rejects.toThrow("Unauthorized");
    expect(refresh).not.toHaveBeenCalled();
    expect(getToken()).toBe("current");
    expect(getRefreshToken()).toBe("valid");
  });

  it.each(["ECONNABORTED", "ERR_NETWORK"])("preserves credentials on refresh failure %s", async (code) => {
    storeToken("expired");
    storeRefreshToken("valid");
    vi.spyOn(axios, "post").mockRejectedValue(new AxiosError("Temporary failure", code));
    await expect(axiosClientWithAuth.get("/profile", { adapter: unauthorized })).rejects.toMatchObject({ retryable: true });
    expect(getToken()).toBe("expired");
    expect(getRefreshToken()).toBe("valid");
  });

  it("clears tokens when /api/v1/auth/refresh fails", async () => {
    storeToken("expired-access");
    storeRefreshToken("bad-refresh");

    vi.spyOn(axios, "post").mockRejectedValue(Object.assign(new AxiosError("Refresh expired"), { response: { status: 401 } }));
    axiosClientWithAuth.defaults.adapter = unauthorized;

    await expect(axiosClientWithAuth.get("/api/v1/users/profile")).rejects.toThrow();
    expect(getToken()).toBeUndefined();
    expect(getRefreshToken()).toBeUndefined();
    expect(hasAuthSession()).toBe(false);
  });
});

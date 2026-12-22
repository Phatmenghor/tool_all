/** Utility: token (local storage). */
import { deleteCookie, getCookie, setCookie } from "cookies-next";
import { getUserInfo } from "./userInfo";

export const AUTH_TOKEN_COOKIE = "st-auth-token";
export const REFRESH_TOKEN_COOKIE = "st-refresh-token";
export const DEFAULT_ACCESS_MAX_AGE = 24 * 60 * 60; // 1 day
export const DEFAULT_REFRESH_MAX_AGE = 7 * 24 * 60 * 60; // 7 days

export function getToken(): string | undefined {
  const token = getCookie(AUTH_TOKEN_COOKIE);
  return typeof token === "string" && token.length > 0 ? token : undefined;
}

export function storeToken(token: string | undefined, maxAgeSeconds = DEFAULT_ACCESS_MAX_AGE): void {
  if (typeof window === "undefined") {
    return;
  }
  if (!token) {
    deleteCookie(AUTH_TOKEN_COOKIE, { path: "/" });
    return;
  }

  setCookie(AUTH_TOKEN_COOKIE, token, {
    path: "/",
    maxAge: maxAgeSeconds > 0 ? maxAgeSeconds : DEFAULT_ACCESS_MAX_AGE,
    sameSite: "lax",
  });
}

export function getRefreshToken(): string | undefined {
  const token = getCookie(REFRESH_TOKEN_COOKIE);
  if (typeof token === "string" && token.length > 0) {
    return token;
  }
  const legacy = getUserInfo()?.refreshToken;
  return typeof legacy === "string" && legacy.length > 0 ? legacy : undefined;
}

export function storeRefreshToken(token: string | undefined, maxAgeSeconds = DEFAULT_REFRESH_MAX_AGE): void {
  if (typeof window === "undefined") {
    return;
  }
  if (!token) {
    deleteCookie(REFRESH_TOKEN_COOKIE, { path: "/" });
    return;
  }

  setCookie(REFRESH_TOKEN_COOKIE, token, {
    path: "/",
    maxAge: maxAgeSeconds > 0 ? maxAgeSeconds : DEFAULT_REFRESH_MAX_AGE,
    sameSite: "lax",
  });
}

export function clearRefreshToken(): void {
  deleteCookie(REFRESH_TOKEN_COOKIE, { path: "/" });
}

/**
 * Logout the current user
 */
export function clearToken(): void {
  deleteCookie(AUTH_TOKEN_COOKIE, { path: "/" });
  deleteCookie(REFRESH_TOKEN_COOKIE, { path: "/" });
}

export function hasAuthSession(): boolean {
  return Boolean(getToken() || getRefreshToken());
}

/**
 * Check if user is authenticated
 */
export function isAuthenticated(): boolean {
  return hasAuthSession();
}

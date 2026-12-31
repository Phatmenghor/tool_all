/** Utility: userInfo (local storage). */
import { UserAuthResponseModel } from "@/features/auth/store/models/response/auth-response";
import { getCookie, deleteCookie } from "cookies-next";

const USER_INFO_STORAGE_KEY = "st-user-info";

/**
 * Store user profile/session metadata in localStorage instead of a cookie
 * so large payloads (e.g. Google avatar URLs + tokens) never exceed the 4KB cookie cap.
 */
export function storeUserInfo(user: UserAuthResponseModel | undefined): void {
  if (typeof window === "undefined" || !user) return;

  try {
    window.localStorage.setItem(USER_INFO_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // ignore storage quota / privacy mode errors
  }
  deleteCookie(USER_INFO_STORAGE_KEY, { path: "/" });
}

export function getUserInfo(): UserAuthResponseModel | null {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(USER_INFO_STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {
      // fall through to legacy cookie migration
    }
  }
  const cookieValue = getCookie(USER_INFO_STORAGE_KEY);
  try {
    return cookieValue ? JSON.parse(cookieValue as string) : null;
  } catch {
    return null;
  }
}

export function clearUserInfo(): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(USER_INFO_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  deleteCookie(USER_INFO_STORAGE_KEY, { path: "/" });
}

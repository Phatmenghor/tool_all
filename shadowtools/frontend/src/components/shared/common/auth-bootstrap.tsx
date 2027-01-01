"use client";

/** Auth bootstrap component (common area). */
import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { getRefreshToken, getToken } from "@/utils/local-storage/token";
import { getUserInfo } from "@/utils/local-storage/userInfo";
import { AUTH_REFRESHED_EVENT, refreshAuthSession } from "@/utils/axios";
import type { UserAuthResponseModel } from "@/features/auth/store/models/response/auth-response";
import { logout, setUser } from "@/features/auth/store/slice/auth-slice";
import { getProfileService } from "@/features/auth/store/thunks/auth-thunks";
import { fetchFavoriteIdsService } from "@/features/auth/account/store/thunks/account-thunks";
import { resetAccount } from "@/features/auth/account/store/slice/account-slice";
import { showToast } from "@/components/shared/common/show-toast";

/** Restores the session from cookies/storage, silently exchanges refresh tokens when needed, and syncs profile/favourites. */
export function AuthBootstrap() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const userId = useAppSelector((s) => s.auth.user?.user.id);

  useEffect(() => {
    const onRefreshed = (e: Event) => {
      const session = (e as CustomEvent<UserAuthResponseModel>).detail;
      if (session?.accessToken) dispatch(setUser(session));
    };
    window.addEventListener(AUTH_REFRESHED_EVENT, onRefreshed);

    let cancelled = false;
    let retry: number | undefined;
    const token = getToken();
    const refreshToken = getRefreshToken();
    const info = getUserInfo();

    if (token && info) {
      dispatch(setUser({ ...info, accessToken: token, refreshToken: refreshToken ?? info.refreshToken }));
    } else if (token) {
      dispatch(getProfileService());
    } else if (refreshToken) {
      // A network failure keeps the credentials (see refreshAuthSession): say so once and try again, waiting longer each time.
      const restore = (attempt: number) => {
        refreshAuthSession().then(
          (session) => {
            if (cancelled) return;
            if (session) {
              dispatch(setUser(session));
              return;
            }
            dispatch(logout());
            const path = window.location.pathname;
            if (path.startsWith("/admin") || path.startsWith("/account")) {
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload resets the signed-out client state
              window.location.href = `/login?next=${encodeURIComponent(path + window.location.search)}`;
            }
          },
          (error: Error) => {
            if (cancelled) return;
            if (attempt === 0) showToast.error(error.message);
            retry = window.setTimeout(() => restore(attempt + 1), Math.min(30_000, 2_000 * 2 ** attempt));
          },
        );
      };
      restore(0);
    } else {
      dispatch(logout());
    }

    return () => {
      cancelled = true;
      window.clearTimeout(retry);
      window.removeEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
    };
  }, [dispatch]);

  useEffect(() => {
    dispatch(resetAccount());
    if (isAuthenticated) {
      dispatch(getProfileService());
      dispatch(fetchFavoriteIdsService());
    }
  }, [isAuthenticated, userId, dispatch]);

  return null;
}

"use client";

import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { getToken } from "@/utils/local-storage/token";
import { getUserInfo } from "@/utils/local-storage/userInfo";
import { logout, setUser } from "@/redux/features/auth/store/slice/auth-slice";
import { getProfileService } from "@/redux/features/auth/store/thunks/auth-thunks";
import { fetchFavoriteIdsService, fetchPlanLimitsService } from "@/redux/features/account/store/thunks/account-thunks";
import { resetAccount } from "@/redux/features/account/store/slice/account-slice";

/** Restores the session from the auth cookie, refreshes the profile (so a plan/role change applies) and loads plan limits + favourites. */
export function AuthBootstrap() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const userId = useAppSelector((s) => s.auth.user?.user.id);

  useEffect(() => {
    const token = getToken();
    const info = getUserInfo();
    if (token && info) dispatch(setUser(info));
    else if (!token) dispatch(logout());
  }, [dispatch]);

  useEffect(() => {
    dispatch(resetAccount());
    dispatch(fetchPlanLimitsService());
    if (isAuthenticated) {
      dispatch(getProfileService());
      dispatch(fetchFavoriteIdsService());
    }
  }, [isAuthenticated, userId, dispatch]);

  return null;
}

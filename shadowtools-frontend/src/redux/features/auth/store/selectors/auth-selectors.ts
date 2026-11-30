import { RootState } from "@/redux/store";

export const selectAuthState = (state: RootState) => state.auth;
export const selectIsLoading = (state: RootState) => state.auth.isLoading;
export const selectIsProfileLoading = (state: RootState) => state.auth.isProfileLoading;
export const selectError = (state: RootState) => state.auth.error;
export const selectIsAuthenticated = (state: RootState) => state.auth.isAuthenticated;
export const selectUser = (state: RootState) => state.auth.user;
export const selectProfile = (state: RootState) => state.auth.profile;
export const selectAccessToken = (state: RootState) => state.auth.user?.accessToken ?? null;
export const selectCurrentUser = (state: RootState) => state.auth.profile ?? state.auth.user?.user ?? null;
export const selectUserRole = (state: RootState) => selectCurrentUser(state)?.role ?? null;
export const selectIsStaff = (state: RootState) => {
  const role = selectUserRole(state);
  return role === "ADMIN" || role === "EDITOR";
};
export const selectIsAdmin = (state: RootState) => selectUserRole(state) === "ADMIN";

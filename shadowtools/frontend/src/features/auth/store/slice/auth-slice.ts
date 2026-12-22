/**
 * Auth Feature - Redux Slice
 */
import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { clearToken, getToken, hasAuthSession, storeRefreshToken, storeToken } from "@/utils/local-storage/token";
import { clearUserInfo, storeUserInfo } from "@/utils/local-storage/userInfo";
import { UserAuthResponseModel } from "../models/response/auth-response";
import { AuthState } from "../models/type/auth-types";
import {
  changePasswordService,
  getProfileService,
  loginService,
  googleLoginService,
  logoutService,
  registerService,
  updateProfileService,
} from "../thunks/auth-thunks";

const initialState: AuthState = {
  isAuthenticated: false,
  user: null,
  profile: null,
  isLoading: false,
  isProfileLoading: false,
  error: null,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    /** Rehydrate from the cookie on first client render. */
    setUser: (state, action: PayloadAction<UserAuthResponseModel>) => {
      state.user = action.payload;
      state.isAuthenticated = !!action.payload.accessToken;
    },
    logout: (state) => {
      state.isAuthenticated = false;
      state.user = null;
      state.profile = null;
      state.error = null;
      clearToken();
      clearUserInfo();
    },
    clearError: (state) => {
      state.error = null;
    },
    resetAuthState: () => initialState,
  },
  extraReducers: (builder) => {
    {
      const thunk = loginService;
      builder
        .addCase(thunk.pending, (state) => {
          state.isLoading = true;
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.isLoading = false;
          state.user = action.payload;
          // Replace (never keep) any profile cached from a previous session, otherwise role checks use the old user.
          state.profile = action.payload.user;
          state.isAuthenticated = !!action.payload.accessToken;
          storeToken(action.payload.accessToken, action.payload.expiresIn);
          storeRefreshToken(action.payload.refreshToken);
          storeUserInfo(action.payload);
        })
        .addCase(thunk.rejected, (state, action) => {
          state.isLoading = false;
          state.error = action.payload as string;
          state.isAuthenticated = false;
        });
    }

    {
      const thunk = googleLoginService;
      builder
        .addCase(thunk.pending, (state) => {
          state.isLoading = true;
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.isLoading = false;
          state.user = action.payload;
          // Replace (never keep) any profile cached from a previous session, otherwise role checks use the old user.
          state.profile = action.payload.user;
          state.isAuthenticated = !!action.payload.accessToken;
          storeToken(action.payload.accessToken, action.payload.expiresIn);
          storeRefreshToken(action.payload.refreshToken);
          storeUserInfo(action.payload);
        })
        .addCase(thunk.rejected, (state, action) => {
          state.isLoading = false;
          state.error = action.payload as string;
          state.isAuthenticated = false;
        });
    }

    builder
      .addCase(registerService.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerService.fulfilled, (state) => {
        state.isLoading = false;
      })
      .addCase(registerService.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Logout always clears local credentials, even if the server call fails (e.g. token already expired).
    builder
      .addCase(logoutService.fulfilled, () => {
        clearToken();
        clearUserInfo();
        return initialState;
      })
      .addCase(logoutService.rejected, () => {
        clearToken();
        clearUserInfo();
        return initialState;
      });

    builder
      .addCase(getProfileService.pending, (state) => {
        state.isProfileLoading = true;
      })
      .addCase(getProfileService.fulfilled, (state, action) => {
        state.isProfileLoading = false;
        state.profile = action.payload;
        if (getToken()) state.isAuthenticated = true;
      })
      .addCase(getProfileService.rejected, (state, action) => {
        state.isProfileLoading = false;
        state.error = action.payload as string;
        if (!hasAuthSession()) {
          state.isAuthenticated = false;
          state.user = null;
          state.profile = null;
        }
      });

    builder
      .addCase(updateProfileService.pending, (state) => {
        state.isProfileLoading = true;
      })
      .addCase(updateProfileService.fulfilled, (state, action) => {
        state.isProfileLoading = false;
        state.profile = action.payload;
        if (state.user) state.user.user = action.payload;
      })
      .addCase(updateProfileService.rejected, (state, action) => {
        state.isProfileLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(changePasswordService.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(changePasswordService.fulfilled, (state) => {
        state.isLoading = false;
      })
      .addCase(changePasswordService.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setUser, logout, clearError, resetAuthState } = authSlice.actions;
export default authSlice.reducer;

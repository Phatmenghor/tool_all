import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/local-storage/token", () => ({
  clearToken: vi.fn(),
  getToken: vi.fn(() => undefined),
  hasAuthSession: vi.fn(() => false),
  storeToken: vi.fn(),
}));

import reducer, { logout, setUser } from "./auth-slice";
import { clearToken, storeToken } from "@/utils/local-storage/token";
import {
  getProfileService,
  loginService,
  logoutService,
  updateProfileService,
} from "../thunks/auth-thunks";
import type { UserAuthResponseModel } from "../models/response/auth-response";

const session = { accessToken: "tok", user: { id: "1", displayName: "Ada" } } as unknown as UserAuthResponseModel;
const init = () => reducer(undefined, { type: "init" });
const signedIn = () => reducer(init(), { type: loginService.fulfilled.type, payload: session });

describe("auth slice", () => {
  beforeEach(() => vi.clearAllMocks());

  it("signs in and keeps the token", () => {
    const state = signedIn();
    expect(state.isAuthenticated).toBe(true);
    expect(state.profile).toBe(session.user);
    expect(storeToken).toHaveBeenCalledWith("tok");
  });

  it("shows the failure message when sign-in is rejected", () => {
    const state = reducer(init(), { type: loginService.rejected.type, payload: "Wrong password" });
    expect(state).toMatchObject({ isAuthenticated: false, error: "Wrong password", isLoading: false });
  });

  it("rehydrates the user and logs out", () => {
    const state = reducer(init(), setUser(session));
    expect(state.isAuthenticated).toBe(true);
    const out = reducer(state, logout());
    expect(out.user).toBeNull();
    expect(clearToken).toHaveBeenCalled();
  });

  it("clears credentials after logout even when the server call failed", () => {
    for (const type of [logoutService.fulfilled.type, logoutService.rejected.type]) {
      expect(reducer(signedIn(), { type }).isAuthenticated).toBe(false);
    }
    expect(clearToken).toHaveBeenCalledTimes(2);
  });

  it("drops the session when the profile cannot load and no session exists", () => {
    const state = reducer(signedIn(), { type: getProfileService.rejected.type, payload: "expired" });
    expect(state).toMatchObject({ isAuthenticated: false, user: null, error: "expired" });
  });

  it("keeps the signed-in user in sync after a profile update", () => {
    const updated = { id: "1", displayName: "Grace" };
    const state = reducer(signedIn(), { type: updateProfileService.fulfilled.type, payload: updated });
    expect(state.profile).toBe(updated);
    expect(state.user?.user).toBe(updated);
  });
});

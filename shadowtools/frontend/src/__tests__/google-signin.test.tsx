import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const dispatch = vi.fn();
const toastError = vi.fn();

vi.mock("@/features/auth/store/state/auth-state", () => ({ useAuthState: () => ({ dispatch }) }));
// keep the real thunks (the slice needs their action creators); only make googleLoginService(token) a plain action for the dispatch mock
vi.mock("@/features/auth/store/thunks/auth-thunks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/auth/store/thunks/auth-thunks")>();
  const real = actual.googleLoginService;
  const wrapped = Object.assign((t: string) => ({ type: "auth/googleLogin", arg: t }), {
    pending: real.pending,
    fulfilled: real.fulfilled,
    rejected: real.rejected,
  });
  return { ...actual, googleLoginService: wrapped };
});
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { error: (m: string) => toastError(m), success: vi.fn() } }));
vi.mock("@/lib/google-identity", () => ({ loadGoogleIdentity: vi.fn(() => Promise.resolve()) }));

import { loadGoogleIdentity } from "@/lib/google-identity";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { googleLoginService } from "@/features/auth/store/thunks/auth-thunks";
import authReducer from "@/features/auth/store/slice/auth-slice";

type Cb = (r: { credential: string }) => void | Promise<void>;
let captured: Cb | null = null;
const renderButton = vi.fn();

beforeEach(() => {
  captured = null;
  renderButton.mockReset();
  dispatch.mockReset();
  toastError.mockReset();
  (window as unknown as { google: unknown }).google = {
    accounts: {
      id: {
        initialize: (c: { callback: Cb }) => {
          captured = c.callback;
        },
        renderButton,
      },
    },
  };
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete (window as unknown as { google?: unknown }).google;
});

describe("<GoogleSignInButton />", () => {
  it("renders nothing when NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set", () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "");
    const { container } = render(<GoogleSignInButton onSuccess={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    expect(renderButton).not.toHaveBeenCalled();
  });

  it("shows the localized divider and renders the Google button", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "abc.apps.googleusercontent.com");
    render(<GoogleSignInButton onSuccess={() => {}} />);
    expect(screen.getByTestId("google-sign-in")).toBeInTheDocument();
    expect(screen.getByRole("separator")).toHaveTextContent("or");
    await waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));
    expect(renderButton.mock.calls[0][1]).toMatchObject({ text: "continue_with", theme: "outline" });
  });

  it("offers a retry after a Google script error", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "abc.apps.googleusercontent.com");
    vi.mocked(loadGoogleIdentity).mockRejectedValueOnce(new Error("offline"));
    render(<GoogleSignInButton onSuccess={() => {}} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load Google sign-in");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends the credential to the backend and reports the session", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "abc.apps.googleusercontent.com");
    const session = { accessToken: "a", refreshToken: "r", tokenType: "Bearer", expiresIn: 3600, user: { id: "1", fullName: "G" } };
    dispatch.mockReturnValue({ unwrap: () => Promise.resolve(session) });
    const onSuccess = vi.fn();
    render(<GoogleSignInButton onSuccess={onSuccess} />);
    await waitFor(() => expect(captured).not.toBeNull());
    await captured!({ credential: "google-id-token" });
    expect(dispatch).toHaveBeenCalledWith({ type: "auth/googleLogin", arg: "google-id-token" });
    expect(onSuccess).toHaveBeenCalledWith(session);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows a friendly error when the backend rejects the token", async () => {
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_CLIENT_ID", "abc.apps.googleusercontent.com");
    dispatch.mockReturnValue({ unwrap: () => Promise.reject("The Google sign-in token is invalid or has expired. Please try again.") });
    const onSuccess = vi.fn();
    render(<GoogleSignInButton onSuccess={onSuccess} />);
    await waitFor(() => expect(captured).not.toBeNull());
    await captured!({ credential: "bad" });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith("The Google sign-in token is invalid or has expired. Please try again.");
  });
});

describe("googleLoginService state", () => {
  it("stores the session exactly like a normal login", async () => {
    const session = {
      accessToken: "access",
      refreshToken: "refresh",
      tokenType: "Bearer",
      expiresIn: 3600,
      user: {
        id: "1",
        email: "g@x.test",
        fullName: "G",
        role: "USER",
        status: "ACTIVE" as const,
        createdAt: "2026-12-05",
        hasPassword: false,
        googleLinked: true,
        authProvider: "GOOGLE" as const,
      },
    };
    let state = authReducer(undefined, googleLoginService.pending("req", "tok"));
    expect(state.isLoading).toBe(true);
    state = authReducer(state, googleLoginService.fulfilled(session, "req", "tok"));
    expect(state.isAuthenticated).toBe(true);
    expect(state.profile?.googleLinked).toBe(true);
    expect(state.profile?.hasPassword).toBe(false);
    expect(state.user?.accessToken).toBe("access");
    state = authReducer(state, googleLoginService.rejected(null, "req", "tok", "boom"));
    expect(state.isAuthenticated).toBe(false);
    expect(state.error).toBe("boom");
  });
});

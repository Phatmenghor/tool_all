import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { ActivityProgress } from "@/components/tools/activity-progress";
import { PublicProfile } from "@/components/profile/public-profile";
import { FavoriteToolButton } from "@/components/site/favorite-tool-button";
import { FavoritesView } from "@/components/site/favorites-view";
import { clampPercent, createSmoothProgress } from "@/lib/progress";
import { FAVORITE_DEBOUNCE_MS, resetFavoritesSyncForTests, toggleFavoriteOptimistic } from "@/lib/favorites-sync";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import type { ToolSummary } from "@/types/catalog";
import { axiosClientWithAuth } from "@/utils/axios";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("@/hooks/use-router", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/tools",
}));

vi.mock("@/components/shared/common/show-toast", () => ({
  showToast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/context/theme-provider", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn(), resolvedTheme: "light" }),
}));

vi.mock("@/utils/local-storage/token", () => ({
  getToken: vi.fn(() => "test-token"),
  getRefreshToken: vi.fn(() => null),
  hasAuthSession: vi.fn(() => true),
}));

vi.mock("@/redux/features/auth/store/state/auth-state", () => ({
  useAuthState: () => ({
    isAuthenticated: true,
    currentUser: {
      id: "u1",
      email: "admin@shadowtools.local",
      displayName: "Admin QA",
      role: "ROLE_ADMIN",
      roleName: "Admin",
      adminAccess: true,
      permissions: ["DASHBOARD_VIEW", "TOOL_EDIT"],
    },
    dispatch: vi.fn(),
  }),
}));

vi.mock("@/utils/axios", () => ({
  axiosClient: { get: vi.fn(), post: vi.fn() },
  axiosClientWithAuth: {
    get: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const sampleTool = (id: string, slug: string, name: string, categorySlug = "pdf-tools", categoryName = "PDF Tools"): ToolSummary => ({
  id,
  code: slug,
  slug,
  name,
  categorySlug,
  categoryName,
  shortDescription: `${name} description`,
  status: "READY",
  usable: true,
});

function makeStore(favorites: ToolSummary[] = [], favoritesLoaded = true) {
  return configureStore({
    reducer: { account: accountReducer },
    preloadedState: {
      account: {
        limits: null,
        favorites,
        favoritesLoaded,
        history: null,
        isHistoryLoading: false,
      },
    },
  });
}

describe("1%–100% progress helpers and ActivityProgress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("clamps percent between 1 and 100 and advances smoothly until finish()", () => {
    expect(clampPercent(-5)).toBe(1);
    expect(clampPercent(0)).toBe(1);
    expect(clampPercent(48.6)).toBe(49);
    expect(clampPercent(150)).toBe(100);

    const seen: number[] = [];
    const ctrl = createSmoothProgress((pct) => seen.push(pct), { start: 1, ceiling: 90, intervalMs: 100 });
    expect(seen[0]).toBe(1);

    vi.advanceTimersByTime(300);
    expect(seen[seen.length - 1]).toBeGreaterThan(1);
    expect(seen[seen.length - 1]).toBeLessThanOrEqual(90);

    ctrl.set(75);
    expect(seen[seen.length - 1]).toBe(75);

    ctrl.finish();
    expect(seen[seen.length - 1]).toBe(100);
  });

  it("renders ActivityProgress with clamped 1% minimum and tabular percentage label", () => {
    render(<ActivityProgress label="Uploading PDF" detail="2.4 MB" percent={0} />);
    expect(screen.getByRole("status")).toHaveTextContent("Uploading PDF");
    expect(screen.getByRole("status")).toHaveTextContent("1%");
    expect(screen.getByTestId("activity-progress-detail")).toHaveTextContent("2.4 MB");
  });

  it("omits empty footer detail row when neither detail nor totalBytes is provided", () => {
    render(<ActivityProgress label="Processing..." percent={42} />);
    expect(screen.getByRole("status")).toHaveTextContent("42%");
    expect(screen.queryByTestId("activity-progress-detail")).toBeNull();
  });
});

describe("Optimistic debounced favorites sync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    resetFavoritesSyncForTests();
  });

  afterEach(() => {
    resetFavoritesSyncForTests();
    vi.useRealTimers();
  });

  it("updates UI immediately at 0ms and coalesces rapid toggles into a single debounced API call", async () => {
    const t1 = sampleTool("t1", "pdf-reader", "PDF Reader");
    const store = makeStore([]);
    vi.mocked(axiosClientWithAuth.put).mockResolvedValueOnce({ data: { data: t1 } });

    toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: store.getState().account.favorites,
      tool: t1,
    });
    // UI state updates synchronously before any network request fires
    expect(store.getState().account.favorites.map((x) => x.id)).toEqual(["t1"]);
    expect(axiosClientWithAuth.put).not.toHaveBeenCalled();

    // Toggling off and back on inside the debounce window cancels previous timer cleanly
    toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: store.getState().account.favorites,
      tool: t1,
    });
    expect(store.getState().account.favorites).toHaveLength(0);

    toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: store.getState().account.favorites,
      tool: t1,
    });
    expect(store.getState().account.favorites.map((x) => x.id)).toEqual(["t1"]);
    expect(axiosClientWithAuth.put).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(FAVORITE_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(axiosClientWithAuth.put).toHaveBeenCalledTimes(1);
    expect(axiosClientWithAuth.put).toHaveBeenCalledWith("/api/v1/account/favorites/t1");
    expect(axiosClientWithAuth.delete).not.toHaveBeenCalled();
  });

  it("sends zero API requests if user toggles on and back off within 400ms", async () => {
    const t1 = sampleTool("t1", "pdf-reader", "PDF Reader");
    const store = makeStore([]);

    toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: store.getState().account.favorites,
      tool: t1,
    });
    expect(store.getState().account.favorites).toHaveLength(1);

    toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: store.getState().account.favorites,
      tool: t1,
    });
    expect(store.getState().account.favorites).toHaveLength(0);

    await act(async () => {
      vi.advanceTimersByTime(FAVORITE_DEBOUNCE_MS + 50);
      await Promise.resolve();
    });

    expect(axiosClientWithAuth.put).not.toHaveBeenCalled();
    expect(axiosClientWithAuth.delete).not.toHaveBeenCalled();
  });

  it("rolls back only the failed tool if background API write rejects", async () => {
    const t1 = sampleTool("t1", "pdf-reader", "PDF Reader");
    const t2 = sampleTool("t2", "merge-pdf", "Merge PDF");
    const store = makeStore([t2]);
    const onError = vi.fn();
    vi.mocked(axiosClientWithAuth.put).mockRejectedValueOnce(new Error("Server error"));

    toggleFavoriteOptimistic({
      dispatch: store.dispatch,
      favorites: store.getState().account.favorites,
      tool: t1,
      onError,
    });
    expect(store.getState().account.favorites.map((x) => x.id)).toEqual(["t1", "t2"]);

    await act(async () => {
      vi.advanceTimersByTime(FAVORITE_DEBOUNCE_MS);
      await Promise.resolve();
    });

    expect(store.getState().account.favorites.map((x) => x.id)).toEqual(["t2"]);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("Public Customer Profile & Favorites UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetFavoritesSyncForTests();
  });

  it("routes public profile menu clicks to /account (never /admin/profile) and displays Favorites + History", async () => {
    const user = userEvent.setup();
    const t1 = sampleTool("t1", "pdf-reader", "PDF Reader");
    const store = makeStore([t1]);

    render(
      <Provider store={store}>
        <PublicProfile labels={{ history: "My history", favorites: "Favorites", signOut: "Log out" }} />
      </Provider>,
    );

    await user.click(screen.getByRole("button", { name: "Account menu" }));
    expect(screen.getByText("Favorites (1)")).toBeInTheDocument();
    expect(screen.getByText("My history")).toBeInTheDocument();
    expect(screen.getByText("Admin console")).toBeInTheDocument();

    await user.click(screen.getByText("See your profile"));
    expect(pushMock).toHaveBeenCalledWith("/account");
    expect(pushMock).not.toHaveBeenCalledWith("/admin/profile");
  });

  it("supports FavoriteToolButton instant toggle and FavoritesView filtering/removal", () => {
    const t1 = sampleTool("t1", "pdf-reader", "PDF Reader", "pdf-tools", "PDF Tools");
    const t2 = sampleTool("t2", "json-formatter", "JSON Formatter", "developer-tools", "Developer Tools");
    const store = makeStore([t1, t2]);

    render(
      <Provider store={store}>
        <FavoritesView mode="public" />
      </Provider>,
    );

    expect(screen.getByText("PDF Reader")).toBeInTheDocument();
    expect(screen.getByText("JSON Formatter")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search favorite tools"), { target: { value: "Reader" } });
    expect(screen.getByText("PDF Reader")).toBeInTheDocument();
    expect(screen.queryByText("JSON Formatter")).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search favorite tools"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove PDF Reader from favorites" }));
    expect(screen.queryByText("PDF Reader")).not.toBeInTheDocument();
    expect(screen.getByText("JSON Formatter")).toBeInTheDocument();
  });

  it("renders FavoriteToolButton safely even outside Redux Provider", () => {
    const t1 = sampleTool("t1", "pdf-reader", "PDF Reader");
    render(<FavoriteToolButton tool={t1} />);
    expect(screen.getByRole("button", { name: "Save tool" })).toBeInTheDocument();
  });
});

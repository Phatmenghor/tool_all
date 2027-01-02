import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => ({
  admin: {} as Record<string, unknown>,
  toolUsage: {} as Record<string, unknown>,
  feedback: {} as Record<string, unknown>,
}));
const dispatch = vi.hoisted(() => vi.fn((a: unknown) => a));

vi.mock("@/redux/store", () => ({ useAppDispatch: () => dispatch, useAppSelector: (sel: (s: unknown) => unknown) => sel(state) }));
vi.mock("@/features/categories/admin/store/thunks/admin-thunks", () => ({
  fetchAdminDashboardService: () => ({ type: "dashboard" }),
  fetchSystemHealthService: () => ({ type: "health" }),
}));
vi.mock("@/features/tool-usage/store/thunks/tool-usage-thunks", () => ({
  fetchToolUsageStatsService: (b: unknown) => ({ type: "stats", b }),
}));
vi.mock("@/features/feedback/store/thunks/feedback-thunks", () => ({ fetchFeedbackStatsService: () => ({ type: "feedback" }) }));

vi.mock("@/features/categories/services/public-category.service", () => ({
  fetchPublicCategories: async () => [{ slug: "pdf-tools", name: "PDF Tools" }],
}));

import { DASHBOARD_REFRESH_MS, DashboardScreen } from "@/features/categories/admin/components/dashboard-screen";

const day = (i: number) => `2026-12-${String(i + 1).padStart(2, "0")}`;
const rank = (slug: string, name: string, views: number, growthPercent: number | null) => ({
  rank: 1,
  slug,
  name,
  categorySlug: "pdf-tools",
  views,
  previousViews: 0,
  growthPercent,
});

const stats = () => ({
  days: 30,
  includeTest: false,
  totalViews: 1500,
  viewsToday: 12,
  views7d: 88,
  viewsInWindow: 400,
  registeredViews: 300,
  guestViews: 100,
  uniqueUsers: 20,
  uniqueGuests: 55,
  testRecords: 7,
  daily: Array.from({ length: 30 }, (_, i) => ({ date: day(i), registered: 2, guest: 1, total: 3 })),
  popular: [rank("merge-pdf", "Merge PDF", 90, 125)],
  trending: [rank("new-tool", "New Tool", 5, null)],
  categories: [{ categorySlug: "pdf-tools", views: 200 }],
  recent: [{ id: "r1", toolName: "Split PDF", guest: true, guestKey: "abc123", occurredAt: "2026-12-22T09:30:00" }],
});

const dashboard = () => ({
  users: 1234,
  usersLast30d: 56,
  toolsByStatus: { READY: 100, IN_PROGRESS: 4, PLANNED: 20, BLOCKED: 2 },
  signupsDaily30d: Array.from({ length: 30 }, (_, i) => ({ date: day(i), count: 1 })),
  feedbackDaily30d: Array.from({ length: 30 }, (_, i) => ({ date: day(i), count: 0 })),
  feedback: { unread: 3, pending: 4 },
});

const health = () => ({
  checkedAt: "2026-12-22T09:30:00Z",
  uptimeSeconds: 90_060,
  services: [
    { key: "database", status: "UP", latencyMs: 4 },
    { key: "freeApi", status: "DOWN", latencyMs: 2000 },
  ],
  memory: { usedBytes: 1024 ** 3, totalBytes: 2 * 1024 ** 3 },
  disk: null,
});

const sent = (type: string) => dispatch.mock.calls.filter(([a]) => (a as { type: string }).type === type).length;
const flush = () => act(async () => {});

beforeEach(() => {
  dispatch.mockClear();
  state.admin = { dashboard: dashboard(), dashboardError: null, health: health(), healthError: null };
  state.toolUsage = { stats: stats(), statsError: null, days: 30, includeTest: false };
  state.feedback = {
    stats: {
      recent: [{ id: "f1", toolName: "Merge PDF", message: "Slow on big files", status: "PENDING", createdAt: "2026-12-23T10:00:00" }],
    },
    statsError: null,
  };
});

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});

describe("Admin dashboard", () => {
  it("reads every source once on mount and shows the key numbers", async () => {
    render(<DashboardScreen />);
    await flush();
    for (const type of ["dashboard", "stats", "feedback", "health"]) expect(sent(type)).toBe(1);
    const kpis = screen.getByTestId("kpi-row");
    for (const text of ["12", "400", "75", "1,234", "100", "20 users · 55 guests", "+56 in 30 days"]) {
      expect(kpis).toHaveTextContent(text);
    }
    expect(screen.getByTestId("updated-ago")).toHaveTextContent("Updated 0 s ago");
    expect(screen.getAllByRole("button", { name: "Refresh" })).toHaveLength(1);
  });

  it("lists what needs attention, the measured health and one newest-first activity feed", async () => {
    render(<DashboardScreen />);
    await flush();
    const attention = screen.getByTestId("attention");
    for (const text of ["Free API is not responding", "Unread feedback: 3", "waiting for review: 4", "Blocked tools: 2"]) {
      expect(attention).toHaveTextContent(text);
    }
    expect(screen.getByTestId("health")).toHaveTextContent("Database");
    expect(screen.getByTestId("health")).toHaveTextContent("Down");
    const items = screen.getByTestId("recent-activity").querySelectorAll("li");
    expect(items[0]).toHaveTextContent("Slow on big files");
    expect(items[1]).toHaveTextContent("Split PDF");
    expect(screen.getByRole("link", { name: "Merge PDF" })).toBeInTheDocument();
    expect(screen.getByText("PDF Tools")).toBeInTheDocument();
  });

  it("switches the one activity chart between metrics and the tool list between popular and rising", async () => {
    render(<DashboardScreen />);
    await flush();
    expect(screen.getByText("Last 30 days · 400 in total")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Sign-ups" }));
    expect(screen.getByText("Last 30 days · 30 in total")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Rising" }));
    expect(screen.getByText("New Tool")).toBeInTheDocument();
    expect(screen.getByText("5 · new")).toBeInTheDocument();
  });

  it("refreshes by itself, but not while the tab is hidden or when paused", async () => {
    vi.useFakeTimers();
    render(<DashboardScreen />);
    await flush();
    await act(async () => {
      vi.advanceTimersByTime(DASHBOARD_REFRESH_MS);
    });
    expect(sent("health")).toBe(2);

    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    await act(async () => {
      vi.advanceTimersByTime(DASHBOARD_REFRESH_MS * 3);
    });
    expect(sent("health")).toBe(2);
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(sent("health")).toBe(3);

    fireEvent.click(screen.getByRole("switch", { name: "Auto refresh" }));
    await act(async () => {
      vi.advanceTimersByTime(DASHBOARD_REFRESH_MS * 3);
    });
    expect(sent("health")).toBe(3);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await flush();
    expect(sent("health")).toBe(4);
  });

  it("keeps the figures on screen after a failed refresh and says so", async () => {
    state.toolUsage.statsError = "Network problem";
    render(<DashboardScreen />);
    await flush();
    expect(screen.getByTestId("kpi-row")).toHaveTextContent("400");
    expect(screen.getAllByText(/Could not refresh, showing the last figures: Network problem/).length).toBeGreaterThan(0);
  });

  it("shows an error per panel when a source never loaded, without hiding the others", async () => {
    state.admin = { dashboard: dashboard(), dashboardError: null, health: null, healthError: "Health check failed" };
    render(<DashboardScreen />);
    await flush();
    expect(screen.getByRole("alert")).toHaveTextContent("Health check failed");
    expect(screen.getByTestId("kpi-row")).toHaveTextContent("1,234");
  });
});

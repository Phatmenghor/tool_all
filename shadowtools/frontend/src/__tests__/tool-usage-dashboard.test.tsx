import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const state = vi.hoisted(() => {
  const day = (i: number) => `2026-12-${String(i + 1).padStart(2, "0")}`;
  const item = (rank: number, slug: string, name: string, views: number, prev: number, g: number | null) => ({
    rank,
    slug,
    name,
    categorySlug: "pdf-tools",
    views,
    previousViews: prev,
    growthPercent: g,
  });
  return {
    toolUsage: {
      days: 30,
      includeTest: false,
      isStatsLoading: false,
      statsError: null,
      stats: {
        days: 30,
        includeTest: false,
        totalViews: 1234,
        viewsToday: 12,
        views7d: 88,
        views30d: 400,
        viewsInWindow: 400,
        registeredViews: 300,
        guestViews: 100,
        uniqueUsers: 20,
        uniqueGuests: 55,
        testRecords: 7,
        daily: Array.from({ length: 30 }, (_, i) => ({ date: day(i), registered: i % 5, guest: i % 3, total: (i % 5) + (i % 3) })),
        popular: [item(1, "merge-pdf", "Merge PDF", 90, 40, 125), item(2, "json-formatter", "JSON Formatter", 50, 50, 0)],
        trending: [item(1, "compress-pdf", "Compress PDF", 30, 10, 200), item(2, "new-tool", "New Tool", 5, 0, null)],
        categories: [{ categorySlug: "pdf-tools", views: 200 }],
        recent: [
          {
            id: "r1",
            toolName: "Merge PDF",
            toolSlug: "merge-pdf",
            guest: true,
            guestKey: "abc1234567",
            userEmail: null,
            userName: null,
            test: false,
            occurredAt: "2026-12-22T09:30:00",
          },
          {
            id: "r2",
            toolName: "Test Tool",
            toolSlug: "t",
            guest: false,
            guestKey: null,
            userEmail: "ann@example.com",
            userName: "Ann",
            test: true,
            occurredAt: "2026-12-22T09:31:00",
          },
        ],
      },
    },
  };
});

const dispatch = vi.hoisted(() => vi.fn((a: unknown) => a));
vi.mock("@/redux/store", () => ({ useAppDispatch: () => dispatch, useAppSelector: (sel: (s: unknown) => unknown) => sel(state) }));
vi.mock("@/features/tool-usage/store/thunks/tool-usage-thunks", () => ({
  fetchToolUsageStatsService: (b: unknown) => ({ type: "stats", b }),
}));

import { ToolUsageDashboard } from "@/components/admin/tool-usage-dashboard";

beforeEach(() => {
  dispatch.mockClear();
  state.toolUsage.stats.days = 30;
  state.toolUsage.days = 30;
  state.toolUsage.includeTest = false;
  state.toolUsage.stats.includeTest = false;
});

describe("Tool usage dashboard section", () => {
  it("requests real traffic for the chosen window on mount", () => {
    render(<ToolUsageDashboard />);
    expect(dispatch).toHaveBeenCalledWith({ type: "stats", b: { days: 30, includeTest: false, limit: 8 } });
  });

  it("shows the real numbers: totals, windows, registered vs guest and hidden test records", () => {
    render(<ToolUsageDashboard />);
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("88")).toBeInTheDocument();
    expect(screen.getByText("400")).toBeInTheDocument();
    expect(screen.getByText("300 / 100")).toBeInTheDocument();
    expect(screen.getByText(/20 users · 55 guests/)).toBeInTheDocument();
    expect(screen.getByText("7 test hidden")).toBeInTheDocument();
  });

  it("lists popular and trending tools with growth, and the recent activity with the test badge", () => {
    render(<ToolUsageDashboard />);
    expect(screen.getByText("Popular tools")).toBeInTheDocument();
    expect(screen.getByText("30 · +200%")).toBeInTheDocument();
    const recent = screen.getByTestId("usage-recent");
    expect(recent).toHaveTextContent("Merge PDF");
    expect(recent).toHaveTextContent("abc1234567");
    expect(recent).toHaveTextContent("ann@example.com");
    expect(recent).toHaveTextContent("Test");
  });

  it("the test switch and the window buttons update the slice", () => {
    render(<ToolUsageDashboard />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Include test records" }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "toolUsage/setUsageIncludeTest", payload: true }));
    fireEvent.click(screen.getByRole("button", { name: "7d" }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "toolUsage/setUsageDays", payload: 7 }));
  });

  it("ignores stats that belong to another window or switch and shows a loading state instead", () => {
    state.toolUsage.stats.days = 7; // the list page loaded a 7 day window into the same slice
    render(<ToolUsageDashboard />);
    expect(screen.queryByText("1,234")).not.toBeInTheDocument();
    expect(document.querySelector("[aria-busy='true']")).not.toBeNull();
  });
});

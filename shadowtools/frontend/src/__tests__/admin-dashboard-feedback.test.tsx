import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => {
  const day = (i: number) => `2026-12-${String(i + 1).padStart(2, "0")}`;
  const recent = [{ id: "f1", toolSlug: "merge-pdf", toolName: "Merge PDF", rating: 4, message: "Slow on big files", status: "PENDING", isRead: false, createdAt: "2026-12-09T10:00:00" }];
  return {
    admin: {
      isDashboardLoading: false,
      error: null,
      dashboard: {
        users: 1234, usersLast30d: 56, jobsLast24h: 78,
        jobsByStatus7d: { QUEUED: 1, PROCESSING: 0, COMPLETED: 15, FAILED: 5, EXPIRED: 80 },
        topTools7d: [{ tool: "merge-pdf", jobs: 40 }, { tool: "compress-pdf", jobs: 22 }],
        toolsByStatus: { READY: 100, IN_PROGRESS: 4, PLANNED: 20, BLOCKED: 1 },
        workerTools: { "powerpoint-to-images": true }, workerReachable: true,
        jobsDaily14d: Array.from({ length: 14 }, (_, i) => ({ date: day(i), completed: i, failed: i % 3, other: 1 })),
        signupsDaily30d: Array.from({ length: 30 }, (_, i) => ({ date: day(i % 28), count: i % 4 })),
        feedbackDaily30d: Array.from({ length: 30 }, (_, i) => ({ date: day(i % 28), count: i % 2 })),
        avgDurationMs7d: 1530, inputBytes7d: 5 * 1024 * 1024, inputFiles7d: 321,
        feedback: { total: 9, unread: 3, pending: 4, avgRating: 4.2 },
      },
    },
    feedback: {
      unread: 3,
      isStatsLoading: false,
      stats: {
        total: 9, unread: 3, byStatus: { PENDING: 4, APPROVED: 2, REJECTED: 1, DONE: 2 },
        avgRating: 4.2, ratingCount: 6, ratingDistribution: { "1": 0, "2": 1, "3": 0, "4": 2, "5": 3 },
        daily30d: [], topTools: [{ toolSlug: "merge-pdf", toolName: "Merge PDF", count: 5, avgRating: 4.5 }], recent,
      },
    },
    toolUsage: { stats: null, isStatsLoading: false, statsError: null, days: 30, includeTest: false },
    listCache: { views: {}, pages: {}, lastKeys: {} },
    recent,
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/admin/feedback",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
const dispatch = vi.fn((a: unknown) => (typeof a === "function" ? { unwrap: async () => state.recent[0] } : a));
vi.mock("@/redux/store", () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (sel: (s: unknown) => unknown) => sel(state),
}));
vi.mock("react-redux", async (orig) => ({ ...(await orig<object>()), useStore: () => ({ getState: () => state }) }));
const post = vi.fn(async () => ({ data: { data: { content: state.recent, pageNo: 1, pageSize: 15, totalElements: 1, totalPages: 1 } } }));
vi.mock("@/utils/axios", () => ({ axiosClientWithAuth: { post: (...a: unknown[]) => post(...(a as [])), get: vi.fn(), put: vi.fn(), delete: vi.fn() }, axiosClient: { post: vi.fn() } }));

import DashboardPage from "@/app/(dashboard)/admin/page";
import FeedbackPage from "@/app/(dashboard)/admin/feedback/page";

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", { writable: true, configurable: true, value: (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) });
});

describe("Admin dashboard", () => {
  it("shows KPI tiles with derived numbers", () => {
    render(<DashboardPage />);
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("+56 in 30 days")).toBeInTheDocument();
    expect(screen.getByText("95.0%")).toBeInTheDocument(); // (15 completed + 80 expired) / (95 + 5 failed)
    expect(screen.getByText("1.5 s")).toBeInTheDocument();
    expect(screen.getByText("321 files · 5.0 MB")).toBeInTheDocument();
    expect(screen.getByText("Slide renderer available")).toBeInTheDocument();
    expect(screen.getByText("Online")).toBeInTheDocument();
    expect(screen.getByText("4 pending review")).toBeInTheDocument();
  });

  it("has the chart cards, each with a table view, and the latest feedback", () => {
    render(<DashboardPage />);
    for (const t of ["Jobs per day", "Most used tools", "New users", "Feedback received", "Tool catalog", "Feedback review", "Ratings", "Latest feedback"]) {
      expect(screen.getByRole("heading", { name: t })).toBeInTheDocument();
    }
    expect(screen.getByText("Slow on big files")).toBeInTheDocument();
    const before = screen.queryAllByRole("table").length;
    fireEvent.click(screen.getAllByRole("button", { name: /Show as table/ })[0]);
    expect(screen.getAllByRole("table").length).toBe(before + 1);
  });
});

describe("Admin feedback page", () => {
  it("lists feedback with a plain status select first among the filters", async () => {
    render(<FeedbackPage />);
    expect(screen.getAllByTestId("filter-inline")[0]).toHaveTextContent("Status");
    expect(screen.getAllByTestId("filter-inline")[0]).toHaveTextContent(/^Status\s*All status$/);
    expect(screen.getAllByTestId("filter-inline")[1]).toHaveTextContent("Read");
    expect(screen.getAllByTestId("filter-inline")[2]).toHaveTextContent("Rating");
    expect(screen.queryAllByTestId("filter-extra")).toHaveLength(0); // All 3 filters fit on one row on desktop
    expect(screen.getByTestId("feedback-summary")).toHaveTextContent("3 unread");
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/v1/admin/feedback/all", expect.objectContaining({ pageNo: 1 })));
    expect(await screen.findByText("Slow on big files")).toBeInTheDocument();
  });
});

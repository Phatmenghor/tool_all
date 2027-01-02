import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => {
  const day = (i: number) => `2026-12-${String(i + 1).padStart(2, "0")}`;
  const recent = [
    {
      id: "f1",
      toolSlug: "merge-pdf",
      toolName: "Merge PDF",
      rating: 4,
      message: "Slow on big files",
      status: "PENDING",
      isRead: false,
      createdAt: "2026-12-09T10:00:00",
    },
  ];
  return {
    feedback: {
      unread: 3,
      isStatsLoading: false,
      statsError: null,
      stats: {
        total: 9,
        unread: 3,
        byStatus: { PENDING: 4, APPROVED: 2, REJECTED: 1, DONE: 2 },
        avgRating: 4.2,
        ratingCount: 6,
        daily30d: [],
        recent,
      },
    },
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
vi.mock("@/utils/axios", () => ({
  axiosClientWithAuth: { post: (...a: unknown[]) => post(...(a as [])), get: vi.fn(), put: vi.fn(), delete: vi.fn() },
  axiosClient: { post: vi.fn() },
}));

import FeedbackPage from "@/app/(dashboard)/admin/feedback/page";

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (q: string) => ({
      matches: false,
      media: q,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      onchange: null,
      dispatchEvent: () => false,
    }),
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

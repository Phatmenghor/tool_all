import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/redux/store";
import { ToolsScreen } from "../../components/tools-screen";
import { toToolRow, type TestingRow } from "../testing.model";

const api = vi.hoisted(() => ({
  fetchTestingTools: vi.fn(),
  fetchTestingStats: vi.fn(),
}));
vi.mock("../testing.service", () => ({ ...api, isStaleVersion: () => false }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/admin/tools",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/features/categories/admin/services/categories-admin.service", async (original) => ({
  ...(await original<object>()),
  fetchAdminCategoryTree: vi.fn().mockResolvedValue([]),
}));

const row: TestingRow = {
  toolId: "t1",
  slug: "text-cleaner",
  name: "Text Cleaner",
  categoryName: "Text",
  toolStatus: "TESTED",
  createdAt: "2026-01-01T00:00:00Z",
  automatedStatus: "PASSED",
  manualStatus: "NOT_TESTED",
  overallStatus: "MANUAL_PENDING",
  retestRequired: false,
  version: 0,
};

describe("admin tools page with test management", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    api.fetchTestingTools.mockResolvedValue({
      content: [toToolRow(row)],
      pageNo: 1,
      pageSize: 15,
      totalElements: 1,
      totalPages: 1,
    });
    api.fetchTestingStats.mockResolvedValue({ total: 1, automatedPercent: 100, manualPercent: 0, overallPercent: 0 });
  });

  it("lists testing columns beside the existing ones and filters from a quick filter", async () => {
    render(
      <Provider store={store}>
        <ToolsScreen />
      </Provider>,
    );
    expect(await screen.findByText("Text Cleaner")).toBeInTheDocument();
    for (const header of ["Runtime", "Created", "Automated test", "Manual test", "Overall verification", "Tested by"])
      expect(screen.getByRole("columnheader", { name: new RegExp(header) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Testing actions for Text Cleaner" })).toBeInTheDocument();
    expect(await screen.findByTestId("counter-total")).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "Never tested" }));
    await waitFor(() =>
      expect(api.fetchTestingTools).toHaveBeenLastCalledWith(expect.objectContaining({ quickFilter: "NEVER_TESTED", pageNo: 1 })),
    );
  });
});

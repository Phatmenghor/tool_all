import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/redux/store";
import { toolsActions, TOOL_DEFAULT_FILTERS } from "../../store/slice/tooladmin-slices";
import { ToolsScreen } from "../../components/tools-screen";
import { testingChoice, testingChoiceFilters, visibleFilters } from "../testing-status";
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
const untested: TestingRow = { ...row, toolId: "t2", slug: "other", name: "Other Tool", automatedStatus: "FAILED" };

describe("admin tools page testing status", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    api.fetchTestingTools.mockResolvedValue({
      content: [toToolRow(row), toToolRow(untested)],
      pageNo: 1,
      pageSize: 15,
      totalElements: 2,
      totalPages: 1,
    });
  });

  it("shows only the two done statuses and sends their filters", async () => {
    render(
      <Provider store={store}>
        <ToolsScreen />
      </Provider>,
    );
    expect(await screen.findByText("Text Cleaner")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Testing/ })).toBeInTheDocument();
    for (const gone of ["Automated test", "Overall verification", "Tested by"])
      expect(screen.queryByRole("columnheader", { name: new RegExp(gone) })).not.toBeInTheDocument();
    expect(screen.getByText("Auto testing done")).toBeInTheDocument();
    expect(screen.queryByText("Manual testing done")).not.toBeInTheDocument();
    expect(screen.getByText("---")).toBeInTheDocument();
    expect(api.fetchTestingStats).not.toHaveBeenCalled();

    act(() => {
      store.dispatch(toolsActions.setFilters(testingChoiceFilters("MANUAL")));
    });
    await waitFor(() =>
      expect(api.fetchTestingTools).toHaveBeenLastCalledWith(
        expect.objectContaining({ manualStatus: "PASSED", retestRequired: false, pageNo: 1 }),
      ),
    );
  });

  it("maps the two choices and drops filters the page cannot show", () => {
    expect(testingChoice(testingChoiceFilters("AUTO"))).toBe("AUTO");
    expect(testingChoice(testingChoiceFilters("ALL"))).toBe("ALL");
    const sent = visibleFilters({ ...TOOL_DEFAULT_FILTERS, quickFilter: "NEVER_TESTED", severity: "HIGH", manualStatus: "FAILED" });
    expect(sent).toEqual(TOOL_DEFAULT_FILTERS);
  });
});

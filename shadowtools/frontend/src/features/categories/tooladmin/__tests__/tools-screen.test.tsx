import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/redux/store";
import { ToolsScreen } from "../components/tools-screen";

const api = vi.hoisted(() => ({ fetchAdminTools: vi.fn(), updateAdminToolTestStatus: vi.fn() }));
vi.mock("../services/tools-admin.service", async (original) => ({ ...(await original<object>()), ...api }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/admin/tools",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/features/categories/admin/services/categories-admin.service", async (original) => ({
  ...(await original<object>()),
  fetchAdminCategoryTree: vi.fn().mockResolvedValue([]),
}));

const tool = {
  id: "t1",
  slug: "text-cleaner",
  name: "Text Cleaner",
  categoryName: "Text",
  status: "TESTED",
  createdAt: "2026-01-01T00:00:00Z",
};

describe("admin tools page", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    api.fetchAdminTools.mockResolvedValue({ content: [tool], pageNo: 1, pageSize: 15, totalElements: 1, totalPages: 1 });
  });

  it("lists tools sorted by created date and has no testing column", async () => {
    render(
      <Provider store={store}>
        <ToolsScreen />
      </Provider>,
    );
    expect(await screen.findByText("Text Cleaner")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /Testing/ })).not.toBeInTheDocument();
    await waitFor(() => expect(api.fetchAdminTools).toHaveBeenCalledWith(expect.objectContaining({ pageNo: 1, pageSize: 15 })));
    expect(api.fetchAdminTools.mock.calls[0][0]).not.toHaveProperty("manualStatus");
  });

  it("saves the tested mark at once and puts it back when saving fails", async () => {
    let fail: (e: Error) => void = () => {};
    api.updateAdminToolTestStatus.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Provider store={store}>
        <ToolsScreen />
      </Provider>,
    );
    const mark = await screen.findByRole("switch", { name: "Tested: Text Cleaner" });
    expect(mark).not.toBeChecked();
    fireEvent.click(mark);
    expect(api.updateAdminToolTestStatus).toHaveBeenCalledWith("t1", "SUCCESS");
    await waitFor(() => expect(screen.getByRole("switch", { name: /Text Cleaner/ })).toBeChecked());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fail(new Error("nope"));
    await waitFor(() => expect(screen.getByRole("switch", { name: /Text Cleaner/ })).not.toBeChecked());
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const row = vi.hoisted(() => ({
  id: "u1",
  toolId: "t1",
  toolSlug: "merge-pdf",
  toolName: "Merge PDF",
  categorySlug: "pdf-tools",
  userId: null,
  userEmail: null,
  userName: null,
  guest: true,
  guestKey: "abcdef1234",
  source: "SEARCH",
  openId: "open-1",
  occurredAt: "2026-12-22T09:30:00",
  test: false,
  createdAt: "2026-12-22T09:30:00",
  updatedAt: "2026-12-22T09:30:00",
}));
const registered = vi.hoisted(() => ({
  ...row,
  id: "u2",
  toolSlug: "json-formatter",
  toolName: "JSON Formatter",
  guest: false,
  guestKey: null,
  userId: "x",
  userEmail: "ann@example.com",
  userName: "Ann",
  test: true,
  source: "DIRECT",
}));

const state = vi.hoisted(() => ({
  toolUsage: {
    stats: { days: 7, includeTest: true, testRecords: 3 },
    isStatsLoading: false,
    statsError: null,
    days: 30,
    includeTest: false,
  },
  listCache: { views: {}, pages: {}, lastKeys: {} },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/admin/tool-usage",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
const unwrap = vi.hoisted(() => vi.fn(async () => ({ deleted: 2 })));
const dispatch = vi.hoisted(() => vi.fn((a: unknown) => (typeof a === "function" ? { unwrap } : a)));
vi.mock("@/redux/store", () => ({ useAppDispatch: () => dispatch, useAppSelector: (sel: (s: unknown) => unknown) => sel(state) }));
vi.mock("react-redux", async (orig) => ({ ...(await orig<object>()), useStore: () => ({ getState: () => state }) }));
const post = vi.hoisted(() => vi.fn());
vi.mock("@/utils/axios", () => ({
  axiosClientWithAuth: { post, get: vi.fn() },
  axiosClient: { post, get: vi.fn(async () => ({ data: { data: [{ slug: "pdf-tools", name: "PDF" }] } })) },
}));
vi.mock("@/hooks/use-public-categories", () => ({
  usePublicCategories: () => ({
    categories: [
      { slug: "pdf-tools", name: "PDF" },
      { slug: "json-tools", name: "JSON" },
    ],
    loading: false,
    search: vi.fn(),
  }),
}));
const exportFn = vi.hoisted(() => vi.fn(async () => ({ blob: new Blob(["x"]), fileName: "tool-usage-test.csv" })));
vi.mock("@/features/tool-usage/store/thunks/tool-usage-thunks", async (orig) => ({
  ...(await orig<object>()),
  exportToolUsage: exportFn,
  deleteAllToolUsageService: (b: unknown) => ({ type: "deleteAll", b }),
  deleteToolUsageService: (b: unknown) => ({ type: "delete", b }),
  fetchToolUsageStatsService: (b: unknown) => ({ type: "stats", b }),
  createToolUsageService: (b: unknown) => ({ type: "create", b }),
  updateToolUsageService: (b: unknown) => ({ type: "update", b }),
}));

import UsagePage from "@/app/(dashboard)/admin/tool-usage/page";

beforeEach(() => {
  vi.clearAllMocks();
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
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  post.mockImplementation(async (url: string) => {
    if (url.endsWith("/tool-usage/all"))
      return { data: { data: { content: [row, registered], pageNo: 1, pageSize: 15, totalElements: 2, totalPages: 1 } } };
    return { data: { data: { content: [], totalElements: 0 } } };
  });
});

const listBodies = () =>
  post.mock.calls.filter(([u]) => String(u).endsWith("/tool-usage/all")).map(([, b]) => b as Record<string, unknown>);

describe("Admin tool usage page", () => {
  it("lists guest and registered rows with the test flag and sends the list request as a body", async () => {
    render(<UsagePage />);
    expect(await screen.findByText("Merge PDF")).toBeInTheDocument();
    expect(screen.getByText("JSON Formatter")).toBeInTheDocument();
    expect(screen.getByText("ann@example.com")).toBeInTheDocument();
    expect(screen.getByText("abcdef1234")).toBeInTheDocument();
    expect(screen.getAllByText("Test").length).toBeGreaterThan(0);
    expect(screen.getByTestId("usage-summary")).toHaveTextContent("2 records");
    expect(screen.getByTestId("usage-summary")).toHaveTextContent("3 test records");
    expect(listBodies()[0]).toMatchObject({ pageNo: 1, pageSize: 15 });
    expect(post.mock.calls.every(([u]) => !String(u).includes("?"))).toBe(true);
  });

  it("has a filter for tool, category, visitor, source, test flag and the date range", async () => {
    render(<UsagePage />);
    await screen.findByText("Merge PDF");
    const filters = [...screen.getAllByTestId("filter-inline"), ...screen.queryAllByTestId("filter-extra")]
      .map((n) => n.textContent ?? "")
      .join("|");
    for (const label of ["Tool", "Category", "Visitor", "Source", "Records", "From", "To"]) expect(filters).toContain(label);
  });

  it("searches on the server", async () => {
    render(<UsagePage />);
    await screen.findByText("Merge PDF");
    fireEvent.change(screen.getByRole("textbox", { name: /Search tool/ }), { target: { value: "merge" } });
    await waitFor(() => expect(listBodies().some((b) => b.search === "merge")).toBe(true));
  });

  it("exports the filtered rows to a CSV file without paging fields", async () => {
    render(<UsagePage />);
    await screen.findByText("Merge PDF");
    fireEvent.click(screen.getByTestId("usage-export"));
    await waitFor(() => expect(exportFn).toHaveBeenCalled());
    const body = (exportFn.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(body).toMatchObject({ maxRows: 50000 });
    expect(body).not.toHaveProperty("pageNo");
    expect(body).not.toHaveProperty("pageSize");
  });

  it("bulk delete needs the typed confirmation and sends confirm: true with the current filters", async () => {
    render(<UsagePage />);
    await screen.findByText("Merge PDF");
    fireEvent.click(screen.getByTestId("usage-delete-all"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("2 records");
    const confirm = within(dialog).getByRole("button", { name: /Delete permanently/ });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "DELETE" } });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(dispatch.mock.calls.some(([a]) => (a as { type?: string }).type === "deleteAll")).toBe(true));
    const action = dispatch.mock.calls
      .map(([a]) => a as { type?: string; b?: Record<string, unknown> })
      .find((a) => a.type === "deleteAll")!;
    expect(action.b).toMatchObject({ confirm: true });
    expect(action.b).not.toHaveProperty("pageNo");
  });

  it("opens the new-record form with the tool picker", async () => {
    render(<UsagePage />);
    await screen.findByText("Merge PDF");
    fireEvent.click(screen.getByTestId("new-button"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Create new usage record");
    expect(within(dialog).getByLabelText(/Test record/)).toBeInTheDocument();
  });
});

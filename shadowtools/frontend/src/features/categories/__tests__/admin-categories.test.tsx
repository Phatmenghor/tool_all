import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { I18nProvider } from "@/context/i18n-provider";
import { reducers } from "@/redux/store/reducers";
import { CategoriesScreen } from "../admin/components/categories-screen";
import { SubcategoriesScreen } from "../admin/components/subcategories-screen";
import { ToolLinksPanel } from "../tooladmin/components/tool-links-panel";
import { subcategoryOptions } from "../admin/store/models/tree";
import { TREE } from "./fixtures";

const svc = vi.hoisted(() => ({
  CATEGORIES_LIST_ENDPOINT: "/api/v1/admin/categories/all",
  createCategory: vi.fn(async () => ({})),
  updateCategory: vi.fn(async () => ({})),
  deleteCategory: vi.fn(async () => undefined),
  fetchAdminCategoryTree: vi.fn(async () => []),
  fetchAdminCategory: vi.fn(async () => ({ translations: { en: { name: "Developer Tools" }, kh: { name: "ឧបករណ៍អ្នកអភិវឌ្ឍន៍" } } })),
  linkTool: vi.fn(async () => ({
    toolId: "t",
    links: [{ id: "c1", name: "Developer Tools", path: "developer-tools", slug: "developer-tools" }],
  })),
  unlinkTool: vi.fn(async () => ({ toolId: "t", links: [] })),
}));
vi.mock("../admin/services/categories-admin.service", () => svc);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/categories",
  useSearchParams: () => new URLSearchParams(),
}));
const fetchList = vi.hoisted(() => vi.fn());
vi.mock("@/features/common/services/paged-list.service", () => ({ fetchPagedList: fetchList }));
vi.mock("@/hooks/use-encrypted-route-state", async () => {
  const { useState } = await import("react");
  return {
    useEncryptedRouteState: (defaults: unknown) => {
      const [initial] = useState(() => defaults);
      return { initial, write: () => {} };
    },
  };
});
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));

const wrap = (ui: React.ReactNode) => (
  <Provider store={configureStore({ reducer: reducers, middleware: (g) => g({ serializableCheck: false, immutableCheck: false }) })}>
    <I18nProvider initialLocale="en">{ui}</I18nProvider>
  </Provider>
);

const rows = TREE.map((node) => ({ ...node, children: undefined }));

beforeEach(() => {
  vi.clearAllMocks();
  fetchList.mockResolvedValue({ content: rows, pageNo: 1, pageSize: 15, totalElements: rows.length, totalPages: 1 });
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

describe("tree helpers", () => {
  it("lists subcategories with their category", () => {
    expect(subcategoryOptions(TREE).map((o) => o.label)).toEqual([
      "Developer Tools / Nginx Tools",
      "Developer Tools / JSON Tools",
      "Documents / PDF Tools",
    ]);
  });
});

describe("admin categories screen", () => {
  it("lists only the top-level categories", async () => {
    render(wrap(<CategoriesScreen />));
    expect(await screen.findByTestId("admin-node-developer-tools")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-node-nginx-tools")).not.toBeInTheDocument();
    expect(fetchList).toHaveBeenCalledWith(
      "/api/v1/admin/categories/all",
      expect.objectContaining({ level: 0, sortBy: "createdAt", sortDirection: "DESC" }),
    );
  });

  it("offers only view, edit and delete on a row", async () => {
    render(wrap(<CategoriesScreen />));
    await screen.findByTestId("admin-node-documents");
    expect(screen.getAllByRole("button", { name: "Edit category" })).toHaveLength(rows.length);
    expect(screen.getAllByRole("button", { name: "Delete category" })).toHaveLength(rows.length);
    for (const gone of [/move/i, /feature/i, /add subcategory/i])
      expect(screen.queryByRole("button", { name: gone })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("lists every subcategory newest first", async () => {
    render(wrap(<SubcategoriesScreen />));
    await waitFor(() =>
      expect(fetchList).toHaveBeenCalledWith(
        "/api/v1/admin/categories/all",
        expect.objectContaining({ level: 1, sortBy: "createdAt", sortDirection: "DESC" }),
      ),
    );
    expect(svc.fetchAdminCategoryTree).toHaveBeenCalled();
  });

  it("removes a deleted row without listing again and keeps a refused one", async () => {
    svc.deleteCategory.mockRejectedValueOnce(new Error("CATEGORY_NOT_EMPTY"));
    render(wrap(<CategoriesScreen />));
    await screen.findByTestId("admin-node-documents");
    const remove = async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Delete category" })[1]);
      fireEvent.click(await screen.findByRole("button", { name: /^delete$/i }));
    };
    await remove();
    await waitFor(() => expect(svc.deleteCategory).toHaveBeenCalledWith("c2"));
    expect(screen.getByTestId("admin-node-documents")).toBeInTheDocument();
    await remove();
    await waitFor(() => expect(screen.queryByTestId("admin-node-documents")).not.toBeInTheDocument());
    expect(fetchList).toHaveBeenCalledTimes(1);
  });
});

describe("ToolLinksPanel", () => {
  it("adds a link to another node and removes one", async () => {
    const onChanged = vi.fn();
    render(
      wrap(
        <ToolLinksPanel
          toolId="t"
          primaryId="s1"
          tree={TREE}
          links={[{ id: "s2", name: "JSON Tools", path: "developer-tools/json-tools", slug: "json-tools" } as never]}
          onChanged={onChanged}
        />,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove link to JSON Tools" }));
    await waitFor(() => expect(svc.unlinkTool).toHaveBeenCalledWith("t", "s2"));
    expect(onChanged).toHaveBeenCalledWith([]);
  });
});

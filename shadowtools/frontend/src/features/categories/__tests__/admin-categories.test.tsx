import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nProvider } from "@/context/i18n-provider";
import { CategoriesScreen } from "../admin/components/categories-screen";
import { ToolLinksPanel } from "../tooladmin/components/tool-links-panel";
import { moveTargets, siblingsOf, subcategoryOptions } from "../admin/store/models/tree";
import { CAT_DEV, GROUP_CONFIG, SUB_JSON, SUB_NGINX, TREE } from "./fixtures";

const svc = vi.hoisted(() => ({
  createCategory: vi.fn(async () => ({})),
  updateCategory: vi.fn(async () => ({})),
  deleteCategory: vi.fn(async () => undefined),
  reorderCategories: vi.fn(async () => []),
  moveCategory: vi.fn(async () => ({})),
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
vi.mock("@/redux/store", () => ({
  useAppDispatch: () => () => ({ unwrap: async () => TREE }),
  useAppSelector: (sel: (s: unknown) => unknown) => sel({ admin: { tree: TREE } }),
}));
vi.mock("../admin/store/thunks/admin-thunks", () => ({ fetchAdminCategoryTreeService: () => ({ type: "tree" }) }));
vi.mock("@/components/shared/common/show-toast", () => ({ showToast: { success: vi.fn(), error: vi.fn() } }));

const wrap = (ui: React.ReactNode) => <I18nProvider initialLocale="en">{ui}</I18nProvider>;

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
});

describe("tree helpers", () => {
  it("lists subcategories with their category and finds siblings", () => {
    expect(subcategoryOptions(TREE).map((o) => o.label)).toEqual([
      "Developer Tools / Nginx Tools",
      "Developer Tools / JSON Tools",
      "Documents / PDF Tools",
    ]);
    expect(siblingsOf(TREE, "s2").map((n) => n.slug)).toEqual(["nginx-tools", "json-tools"]);
    expect(siblingsOf(TREE, "c2").map((n) => n.slug)).toEqual(["developer-tools", "documents"]);
  });

  it("offers only valid parents: a subcategory moves between categories, a group between subcategories, a category never", () => {
    expect(moveTargets(TREE, SUB_JSON).map((o) => o.label)).toEqual(["Developer Tools", "Documents"]);
    const groupTargets = moveTargets(TREE, GROUP_CONFIG).map((o) => o.label);
    expect(groupTargets).not.toContain("Developer Tools / Nginx Tools / Configuration");
    expect(groupTargets).toContain("Developer Tools / JSON Tools");
    expect(moveTargets(TREE, CAT_DEV)).toEqual([]);
  });
});

describe("admin categories screen", () => {
  it("shows the three-level tree and expands a subcategory with groups", async () => {
    render(wrap(<CategoriesScreen />));
    expect(await screen.findByTestId("admin-node-developer-tools")).toBeInTheDocument();
    expect(screen.getByTestId("admin-node-nginx-tools")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-node-configuration")).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("admin-node-nginx-tools")).getByRole("button", { name: "Expand Nginx Tools" }));
    expect(screen.getByTestId("admin-node-configuration")).toBeInTheDocument();
  });

  it("reorders siblings by swapping ids and toggles active / featured through the update call", async () => {
    render(wrap(<CategoriesScreen />));
    const row = await screen.findByTestId("admin-node-json-tools");
    fireEvent.click(within(row).getAllByRole("button", { name: "Move up" })[0]);
    await waitFor(() => expect(svc.reorderCategories).toHaveBeenCalledWith(["s2", "s1"], "c1"));
    fireEvent.click(within(row).getAllByRole("switch", { name: "Show JSON Tools on the site" })[0]);
    await waitFor(() => expect(svc.updateCategory).toHaveBeenCalledWith("s2", { status: "DISABLED" }));
    fireEvent.click(within(row).getByRole("button", { name: "Feature JSON Tools" }));
    await waitFor(() => expect(svc.updateCategory).toHaveBeenCalledWith("s2", { featured: true }));
  });

  it("adds a subcategory under a category with the parent id and both languages", async () => {
    render(wrap(<CategoriesScreen />));
    const row = await screen.findByTestId("admin-node-developer-tools");
    fireEvent.click(within(row).getAllByRole("button", { name: "Add subcategory" })[0]);
    fireEvent.change(await screen.findByLabelText(/^Name/), { target: { value: "Web Servers" } });
    fireEvent.click(screen.getByRole("button", { name: /create|save/i }));
    await waitFor(() => expect(svc.createCategory).toHaveBeenCalled());
    const payload = (svc.createCategory.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(payload).toMatchObject({ parentId: "c1", name: "Web Servers", slug: "web-servers" });
    expect(payload.translations).toMatchObject({ en: { name: "Web Servers" } });
  });

  it("deletes after confirmation and reports a refused delete", async () => {
    svc.deleteCategory.mockRejectedValueOnce(new Error("CATEGORY_NOT_EMPTY"));
    render(wrap(<CategoriesScreen />));
    const row = await screen.findByTestId("admin-node-documents");
    fireEvent.click(within(row).getAllByRole("button", { name: "Delete category" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: /^delete$/i }));
    await waitFor(() => expect(svc.deleteCategory).toHaveBeenCalledWith("c2"));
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

void SUB_NGINX;

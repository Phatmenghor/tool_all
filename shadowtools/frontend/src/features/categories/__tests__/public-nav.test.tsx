import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nProvider } from "@/context/i18n-provider";
import { CategoryBrowser } from "../components/category-browser";
import { CategoryTreeNav } from "../components/category-tree-nav";
import { CategoryMenu } from "@/components/site/category-menu";
import { resetCategoryTreeCache } from "../hooks/use-category-tree";
import { TREE } from "./fixtures";

const postMock = vi.fn();
vi.mock("@/utils/axios", () => ({ axiosClient: { post: (...a: unknown[]) => postMock(...a), get: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const wrap = (ui: React.ReactNode) => <I18nProvider initialLocale="en">{ui}</I18nProvider>;

beforeEach(() => {
  postMock.mockReset();
  resetCategoryTreeCache();
});

describe("CategoryBrowser (/categories)", () => {
  it("lists every category with its subcategories and totals, and searches the tree", () => {
    render(wrap(<CategoryBrowser tree={TREE} />));
    expect(screen.getByText("2 categories, 12 tools")).toBeInTheDocument();
    const dev = screen.getByTestId("category-developer-tools");
    expect(within(dev).getByTestId("child-nginx-tools")).toHaveAttribute("href", "/categories/developer-tools/nginx-tools");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search categories" }), { target: { value: "pdf" } });
    expect(screen.queryByTestId("category-developer-tools")).not.toBeInTheDocument();
    expect(screen.getByTestId("child-pdf-tools")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search categories" }), { target: { value: "zzz" } });
    expect(screen.getByText("No category found")).toBeInTheDocument();
  });
});

describe("CategoryTreeNav", () => {
  it("opens only the branch of the active node and marks it current", () => {
    render(wrap(<CategoryTreeNav tree={TREE} activePath="developer-tools/nginx-tools" />));
    expect(screen.getByTestId("tree-link-nginx-tools")).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("tree-link-configuration")).toBeInTheDocument();
    expect(screen.queryByTestId("tree-link-pdf-tools")).not.toBeInTheDocument();
  });
});

describe("CategoryMenu (header)", () => {
  it("loads the tree when opened and shows the subcategories of a category", async () => {
    postMock.mockResolvedValue({ data: { data: TREE } });
    render(wrap(<CategoryMenu label="Categories" />));
    expect(postMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("category-menu"));
    expect((await screen.findByText("Nginx Tools")).closest("a")).toHaveAttribute("href", "/categories/developer-tools/nginx-tools");
    await waitFor(() => expect(postMock).toHaveBeenCalledWith("/api/v1/public/categories/tree", {}, expect.anything()));
  });

  it("explains when the menu cannot be loaded", async () => {
    postMock.mockRejectedValue(new Error("down"));
    render(wrap(<CategoryMenu label="Categories" />));
    fireEvent.click(screen.getByTestId("category-menu"));
    expect(await screen.findByText("The category menu is not available right now.")).toBeInTheDocument();
  });
});

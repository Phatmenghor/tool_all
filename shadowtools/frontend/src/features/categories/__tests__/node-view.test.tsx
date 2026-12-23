import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nProvider } from "@/context/i18n-provider";
import { NodeView } from "../components/node-view";
import { categoryNodeData, nginxNodeData, NGINX_TOOLS, TREE } from "./fixtures";

const postMock = vi.fn();
vi.mock("@/utils/axios", () => ({ axiosClient: { post: (...a: unknown[]) => postMock(...a), get: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/site/favorite-tool-button", () => ({ FavoriteToolButton: () => null }));

const wrap = (ui: React.ReactNode) => <I18nProvider initialLocale="en">{ui}</I18nProvider>;

beforeEach(() => {
  postMock.mockReset();
  window.scrollTo = vi.fn() as never;
});

describe("NodeView for a subcategory with groups (Nginx)", () => {
  it("shows breadcrumbs, group sections with counts, the sticky group index and popular/featured rows", () => {
    render(wrap(<NodeView initial={nginxNodeData()} tree={TREE} tone="developer-tools" />));
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(trail).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(within(trail).getByRole("link", { name: "Developer Tools" })).toHaveAttribute("href", "/categories/developer-tools");
    expect(screen.getByRole("heading", { level: 1, name: "Nginx Tools" })).toBeInTheDocument();
    const index = screen.getByTestId("group-index");
    expect(within(index).getByTestId("group-chip-configuration")).toHaveTextContent("Configuration");
    expect(within(index).getByTestId("group-chip-security")).toHaveTextContent("1");
    expect(screen.getByRole("heading", { name: /Configuration/ })).toBeInTheDocument();
    expect(screen.getByTestId("popular-row")).toHaveTextContent("Nginx Config Generator");
    expect(screen.getByTestId("featured-row")).toHaveTextContent("Nginx Config Validator");
    expect(screen.getByTestId("related-nodes")).toHaveTextContent("JSON Tools");
  });

  it("shows the type tabs for long lists and filters generators", () => {
    const many = Array.from({ length: 14 }, (_, i) =>
      i === 0
        ? NGINX_TOOLS[0]
        : { ...NGINX_TOOLS[2], id: `c${i}`, slug: `nginx-check-${i}`, name: `Header Checker ${i}`, groupSlug: "security" },
    );
    render(wrap(<NodeView initial={nginxNodeData(many)} tree={TREE} tone="developer-tools" />));
    fireEvent.click(screen.getByRole("tab", { name: "Generators" }));
    expect(screen.getByText("Nginx Config Generator")).toBeInTheDocument();
    expect(screen.queryByText("Header Checker 1")).not.toBeInTheDocument();
    // the group without a generator disappears from the index and the page
    expect(screen.queryByTestId("group-chip-security")).not.toBeInTheDocument();
  });

  it("searches through the API and shows an error state with retry", async () => {
    postMock.mockRejectedValueOnce(new Error("down"));
    render(wrap(<NodeView initial={nginxNodeData()} tree={TREE} tone="developer-tools" />));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search in Nginx Tools" }), { target: { value: "cors" } });
    expect(await screen.findByText("Could not load this page", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledWith(
      "/api/v1/public/categories/node",
      expect.objectContaining({ path: ["developer-tools", "nginx-tools"], search: "cors" }),
      expect.anything(),
    );
    postMock.mockResolvedValueOnce({ data: { data: nginxNodeData([]) } });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByText("No tools match your search")).toBeInTheDocument());
  });

  it("loads the remaining pages when the first page is incomplete", async () => {
    const first = nginxNodeData();
    first.tools = { ...first.tools, totalElements: 4, totalPages: 2 };
    const second = nginxNodeData([{ ...NGINX_TOOLS[2], id: "x", slug: "nginx-extra", name: "Extra Tool", groupSlug: "security" }]);
    second.tools = { ...second.tools, pageNo: 2, totalElements: 4, totalPages: 2 };
    postMock.mockResolvedValue({ data: { data: first } });
    postMock.mockResolvedValueOnce({ data: { data: first } }).mockResolvedValueOnce({ data: { data: second } });
    render(wrap(<NodeView initial={first} tree={TREE} tone="developer-tools" />));
    expect(await screen.findByText("Extra Tool")).toBeInTheDocument();
  });
});

describe("NodeView for a category", () => {
  it("lists its subcategories with counts and the popular row", () => {
    render(wrap(<NodeView initial={categoryNodeData()} tree={TREE} tone="developer-tools" />));
    expect(screen.getByTestId("child-nginx-tools")).toHaveAttribute("href", "/categories/developer-tools/nginx-tools");
    expect(screen.getByTestId("child-json-tools")).toHaveTextContent("5 tools");
    expect(screen.getByTestId("popular-row")).toBeInTheDocument();
    expect(screen.getByTestId("related-nodes")).toHaveTextContent("Documents");
  });

  it("opens the tree drawer on small screens", async () => {
    render(wrap(<NodeView initial={categoryNodeData()} tree={TREE} tone="developer-tools" />));
    fireEvent.click(screen.getByTestId("open-tree"));
    expect(await screen.findAllByTestId("tree-link-documents")).not.toHaveLength(0);
  });
});

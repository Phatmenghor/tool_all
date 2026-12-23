import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const replaceMock = vi.fn();
let currentSearch = "";

vi.mock("@/workspace", () => ({ ToolWorkspaceHost: () => null }));
vi.mock("@/workspace/tracking/tool-open-tracker", () => ({ ToolOpenTracker: () => null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
  usePathname: () => "/tools",
  useSearchParams: () => new URLSearchParams(currentSearch),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const axiosGetMock = vi.fn();
const axiosPostMock = vi.fn();
vi.mock("@/utils/axios", () => ({
  axiosClient: {
    get: (...args: unknown[]) => axiosGetMock(...args),
    post: (...args: unknown[]) => axiosPostMock(...args),
  },
}));

const serverGetMock = vi.fn();
const serverGetOptionalMock = vi.fn();
vi.mock("@/lib/api-server", () => ({
  serverGet: (...args: unknown[]) => serverGetMock(...args),
  serverGetOptional: (...args: unknown[]) => serverGetOptionalMock(...args),
  serverPost: async () => ({ content: [] }),
}));

vi.mock("@/i18n/server", () => ({
  getT: async () => ({ t: (k: string) => k, locale: "en" }),
  getLocale: async () => "en",
}));

vi.mock("@/components/tools/tool-workspace", () => ({
  ToolWorkspace: ({ detail }: { detail: { tool: { slug: string } } }) => <div data-testid="mock-workspace">{detail.tool.slug}</div>,
}));
vi.mock("@/components/site/favorite-tool-button", () => ({
  FavoriteToolButton: () => null,
}));
vi.mock("@/features/feedback/components/tool-feedback-section", () => ({
  ToolFeedbackSection: () => null,
}));
vi.mock("@/components/site/scroll-to-top", () => ({
  ScrollToTop: () => null,
}));
vi.mock("@/components/site/ad-slot", () => ({
  AdSlot: () => null,
}));
vi.mock("@/features/categories/components/tool-details-section", () => ({
  pick: (_kh: boolean, kh: string, en: string) => en || kh,
  ToolDetailsSection: () => null,
}));

import { CategoryCard } from "@/components/site/category-card";
import { ToolsExplorer } from "@/features/categories/components/tools-explorer";
import { ToolPageView } from "@/features/categories/components/tool-page";
import { I18nProvider } from "@/context/i18n-provider";
import { ROUTES } from "@/constants/app-routes/routes";

function wrap(ui: React.ReactNode) {
  return <I18nProvider initialLocale="en">{ui}</I18nProvider>;
}

beforeEach(() => {
  replaceMock.mockReset();
  axiosGetMock.mockReset();
  axiosPostMock.mockReset();
  serverGetMock.mockReset();
  serverGetOptionalMock.mockReset();
  currentSearch = "";

  axiosGetMock.mockImplementation(() => Promise.resolve({ data: { data: [] } }));

  const topCategories = [
    { id: "c1", slug: "pdf-tools", name: "PDF Tools", icon: "FileText", status: "ACTIVE", implementedTools: 62, plannedTools: 0 },
    { id: "c2", slug: "image-tools", name: "Image Tools", icon: "Image", status: "ACTIVE", implementedTools: 60, plannedTools: 0 },
  ];
  const toolsPage = {
    data: {
      data: {
        content: [
          {
            id: "t1",
            code: "imgt_001",
            name: "JPG to PNG",
            slug: "jpg-to-png",
            categorySlug: "image-tools",
            categoryName: "Image Tools",
            categoryIcon: "Image",
            shortDescription: "Convert JPG images to PNG in seconds.",
            strategy: "CLIENT_SIDE",
            engineCode: "jpg-to-png",
            status: "READY",
            usable: true,
          },
        ],
        pageNo: 1,
        pageSize: 15,
        totalElements: 60,
        totalPages: 4,
        last: false,
        first: true,
        hasNext: true,
        hasPrevious: false,
      },
    },
  };
  axiosPostMock.mockImplementation((url: string) => {
    if (url === "/api/v1/public/categories/list") return Promise.resolve({ data: { data: topCategories } });
    if (url === "/api/v1/public/categories/tree")
      return Promise.resolve({ data: { data: topCategories.map((c) => ({ ...c, children: [] })) } });
    return Promise.resolve(toolsPage);
  });
});

describe("Image category routing & filtering", () => {
  it("links a CategoryCard to its /categories/<path> page", () => {
    render(
      wrap(
        <CategoryCard
          category={{
            id: "c2",
            code: "image-tools",
            slug: "image-tools",
            path: "images-design/image-tools",
            level: 1,
            name: "Image Tools",
            icon: "Image",
            status: "ACTIVE",
            featured: false,
            sortOrder: 1,
            childCount: 0,
            toolCount: 60,
            implementedTools: 60,
            plannedTools: 0,
            createdAt: "2026-01-01T00:00:00Z",
          }}
        />,
      ),
    );
    const link = screen.getByRole("link", { name: /Image Tools/i });
    expect(link).toHaveAttribute("href", ROUTES.PUBLIC.CATEGORY("images-design/image-tools"));
    expect(link).toHaveAttribute("href", "/categories/images-design/image-tools");
  });

  it("filters ToolsExplorer strictly by image-tools and shows the Image Tools heading", async () => {
    currentSearch = "category=image-tools";
    render(wrap(<ToolsExplorer initialCategory="image-tools" />));

    await waitFor(() => {
      expect(axiosPostMock).toHaveBeenCalledWith(
        "/api/v1/public/tools/all",
        expect.objectContaining({ categorySlug: "image-tools", pageNo: 1 }),
        expect.anything(),
      );
    });
    expect(await screen.findByRole("heading", { name: "Image Tools" })).toBeInTheDocument();
  });

  it("switches to image-tools when navigating from /tools to /tools?category=image-tools while mounted", async () => {
    currentSearch = "";
    const { rerender } = render(wrap(<ToolsExplorer />));

    await waitFor(() => {
      expect(axiosPostMock).toHaveBeenCalledWith(
        "/api/v1/public/tools/all",
        expect.objectContaining({ categorySlug: undefined }),
        expect.anything(),
      );
    });

    currentSearch = "category=image-tools";
    rerender(wrap(<ToolsExplorer />));

    await waitFor(() => {
      expect(axiosPostMock).toHaveBeenCalledWith(
        "/api/v1/public/tools/all",
        expect.objectContaining({ categorySlug: "image-tools" }),
        expect.anything(),
      );
    });
  });

  it("routes the back button on an Image Tool page to its subcategory page", async () => {
    serverGetMock.mockResolvedValue({
      tool: {
        id: "t1",
        code: "imgt_001",
        name: "JPG to PNG",
        slug: "jpg-to-png",
        categorySlug: "image-tools",
        categoryName: "Image Tools",
        categoryIcon: "Image",
        subcategorySlug: "image-tools",
        subcategoryName: "Image Tools",
        path: "images-design/image-tools",
        shortDescription: "Convert JPG images to PNG in seconds.",
        strategy: "CLIENT_SIDE",
        engineCode: "jpg-to-png",
        status: "READY",
        usable: true,
      },
      breadcrumbs: [
        { name: "Images & Design", slug: "images-design", path: "images-design", level: 0 },
        { name: "Image Tools", slug: "image-tools", path: "images-design/image-tools", level: 1 },
      ],
      definition: {
        files: { label: "JPG images", accept: [".jpg", ".jpeg"], min: 1, max: 20 },
        options: [],
        output: "png|zip",
      },
      seoTitle: "JPG to PNG",
      seoDescription: "Convert JPG images to PNG in seconds.",
      related: [],
    });
    serverGetOptionalMock.mockImplementation((url: string) => Promise.resolve(url.includes("/content") ? { sections: [], faqs: [] } : {}));

    const view = await ToolPageView({ toolSlug: "jpg-to-png" });
    render(view);

    // the breadcrumb and the back button both lead to the subcategory
    const links = screen.getAllByRole("link", { name: "Image Tools" });
    expect(links.length).toBeGreaterThanOrEqual(2);
    for (const link of links) expect(link).toHaveAttribute("href", "/categories/images-design/image-tools");
    expect(screen.getByRole("link", { name: "Images & Design" })).toHaveAttribute("href", "/categories/images-design");
  });
});

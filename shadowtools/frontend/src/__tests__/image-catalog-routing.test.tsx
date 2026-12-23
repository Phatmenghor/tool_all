import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const replaceMock = vi.fn();
let currentSearch = "";

// These tests cover the previous (legacy) client workspace page, which stays available as a fallback; the new workspace has its own tests under src/workspace/__tests__.
vi.mock("@/workspace", () => ({ usesWorkspace: () => false, ToolWorkspaceHost: () => null }));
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
vi.mock("@/components/site/tool-feedback-section", () => ({
  ToolFeedbackSection: () => null,
}));
vi.mock("@/components/site/scroll-to-top", () => ({
  ScrollToTop: () => null,
}));
vi.mock("@/components/site/ad-slot", () => ({
  AdSlot: () => null,
}));
vi.mock("@/components/site/tool-details-section", () => ({
  pick: (_kh: boolean, kh: string, en: string) => en || kh,
  ToolDetailsSection: () => null,
}));

import { CatalogCard } from "@/components/site/catalog-card";
import { ToolsExplorer } from "@/components/site/tools-explorer";
import { ToolPageView } from "@/components/site/tool-page";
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

  axiosGetMock.mockImplementation((url: string) => {
    if (url === "/api/v1/public/catalogs") {
      return Promise.resolve({
        data: {
          data: [
            { id: "c1", slug: "pdf-tools", name: "PDF Tools", icon: "FileText", status: "ACTIVE", implementedTools: 62, plannedTools: 0 },
            { id: "c2", slug: "image-tools", name: "Image Tools", icon: "Image", status: "ACTIVE", implementedTools: 60, plannedTools: 0 },
          ],
        },
      });
    }
    return Promise.resolve({ data: { data: [] } });
  });

  axiosPostMock.mockResolvedValue({
    data: {
      data: {
        content: [
          {
            id: "t1",
            code: "imgt_001",
            name: "JPG to PNG",
            slug: "jpg-to-png",
            catalogSlug: "image-tools",
            catalogName: "Image Tools",
            catalogIcon: "Image",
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
  });
});

describe("Image catalog routing & filtering", () => {
  it("routes CatalogCard for image-tools directly to /tools?catalog=image-tools", () => {
    render(
      wrap(
        <CatalogCard
          catalog={{
            id: "c2",
            code: "image-tools",
            slug: "image-tools",
            name: "Image Tools",
            icon: "Image",
            status: "ACTIVE",
            implementedTools: 60,
            plannedTools: 0,
            createdAt: "2026-01-01T00:00:00Z",
          }}
        />,
      ),
    );
    const link = screen.getByRole("link", { name: /Image Tools/i });
    expect(link).toHaveAttribute("href", ROUTES.PUBLIC.CATALOG("image-tools"));
    expect(link).toHaveAttribute("href", "/tools?catalog=image-tools");
  });

  it("filters ToolsExplorer strictly by image-tools and shows the Image Tools heading", async () => {
    currentSearch = "catalog=image-tools";
    render(wrap(<ToolsExplorer initialCatalog="image-tools" />));

    await waitFor(() => {
      expect(axiosPostMock).toHaveBeenCalledWith(
        "/api/v1/public/tools/all",
        expect.objectContaining({ catalogSlug: "image-tools", pageNo: 1 }),
        expect.anything(),
      );
    });
    expect(await screen.findByRole("heading", { name: "Image Tools" })).toBeInTheDocument();
  });

  it("switches to image-tools when navigating from /tools to /tools?catalog=image-tools while mounted", async () => {
    currentSearch = "";
    const { rerender } = render(wrap(<ToolsExplorer />));

    await waitFor(() => {
      expect(axiosPostMock).toHaveBeenCalledWith(
        "/api/v1/public/tools/all",
        expect.objectContaining({ catalogSlug: undefined }),
        expect.anything(),
      );
    });

    currentSearch = "catalog=image-tools";
    rerender(wrap(<ToolsExplorer />));

    await waitFor(() => {
      expect(axiosPostMock).toHaveBeenCalledWith(
        "/api/v1/public/tools/all",
        expect.objectContaining({ catalogSlug: "image-tools" }),
        expect.anything(),
      );
    });
  });

  it("routes the back button on an Image Tool page straight to /tools?catalog=image-tools", async () => {
    serverGetMock.mockResolvedValue({
      tool: {
        id: "t1",
        code: "imgt_001",
        name: "JPG to PNG",
        slug: "jpg-to-png",
        catalogSlug: "image-tools",
        catalogName: "Image Tools",
        catalogIcon: "Image",
        shortDescription: "Convert JPG images to PNG in seconds.",
        strategy: "CLIENT_SIDE",
        engineCode: "jpg-to-png",
        status: "READY",
        usable: true,
      },
      definition: {
        files: { label: "JPG images", accept: [".jpg", ".jpeg"], min: 1, max: 20 },
        options: [],
        output: "png|zip",
      },
      seoTitle: "JPG to PNG",
      seoDescription: "Convert JPG images to PNG in seconds.",
      related: [],
    });
    serverGetOptionalMock.mockImplementation((url: string) =>
      Promise.resolve(url.includes("/content") ? { sections: [], faqs: [] } : {}),
    );

    const view = await ToolPageView({ toolSlug: "jpg-to-png" });
    render(view);

    const back = screen.getByRole("link", { name: "Image Tools" });
    expect(back).toHaveAttribute("href", "/tools?catalog=image-tools");
  });
});

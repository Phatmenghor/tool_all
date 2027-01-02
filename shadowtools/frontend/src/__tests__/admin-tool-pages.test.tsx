import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PreviewPage from "@/app/(dashboard)/admin/tools/[slug]/page";
import EditPage from "@/app/(dashboard)/admin/tools/[slug]/edit/page";

const preview = vi.hoisted(() => ({
  detail: {
    tool: {
      id: "t1",
      code: "x",
      name: "Retention Builder",
      slug: "retention-builder",
      categorySlug: "data",
      categoryName: "Data",
      status: "READY",
      usable: true,
      strategy: "CLIENT_SIDE",
      engineCode: "retention-builder",
    },
    definition: { files: null, options: [], output: "text" },
    canonicalUrl: "",
    version: "1.0.0",
    related: [],
  },
  engineAvailable: true,
  publiclyVisible: true,
  effectiveEngineCode: "retention-builder",
  effectiveStrategy: "CLIENT_SIDE",
  content: {
    sections: [
      { id: "s1", sectionKey: "about", sectionType: "HTML", titleEn: "About", bodyHtmlEn: "<p>x</p>", sortOrder: 1, visible: true },
    ],
    faqs: [],
  },
  translations: { en: { name: "Retention Builder" }, kh: { name: "អ្នកបង្កើត" } },
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: "retention-builder" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/admin/tools/retention-builder",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/hooks/use-router", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock("@/redux/store", () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (sel: (s: unknown) => unknown) =>
    sel({ admin: { tree: [{ id: "c1", name: "Data", slug: "data", children: [{ id: "s1", name: "CSV", slug: "csv", children: [] }] }] } }),
}));
vi.mock("@/features/categories/admin/store/thunks/admin-thunks", () => ({ fetchAdminCategoryTreeService: () => ({ type: "x" }) }));
vi.mock("@/features/categories/tooladmin/store/thunks/tooladmin-thunks", () => ({ updateAdminToolService: () => ({ type: "y" }) }));
vi.mock("@/utils/axios", () => ({
  axiosClientWithAuth: { get: vi.fn(async () => ({ data: { data: preview } })), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/components/tools/tool-workspace", () => ({
  ToolWorkspace: ({ guide }: { guide?: React.ReactNode }) => <div data-testid="workspace">{guide}</div>,
}));

describe("Admin tool pages", () => {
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

  it("Preview page: preview only, with an Edit link and an Open public page link, and no edit tabs", async () => {
    render(<PreviewPage />);
    await waitFor(() => expect(screen.getByTestId("workspace")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Preview language" })).toHaveTextContent("English");
    expect(screen.getByRole("link", { name: /Edit tool/ })).toHaveAttribute("href", "/admin/tools/retention-builder/edit");
    expect(screen.getByRole("link", { name: /Open public page/ })).toHaveAttribute("href", "/retention-builder");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText(/Guide & Content/)).toBeNull();
    expect(screen.queryByText(/FAQs/)).toBeNull();
    expect(screen.getByTestId("tool-status-row")).toBeInTheDocument();
    expect(screen.getByText("About")).toBeInTheDocument(); // customer guide card from the database content
  });

  it("Edit page: 3 tabs (no JSON tab), switches tab panels, and has no header status row", async () => {
    render(<EditPage />);
    await waitFor(() => expect(screen.getAllByRole("tab").length).toBe(3));
    expect(screen.getAllByRole("tab").map((x) => x.textContent)).toEqual(["Header", "Guide & Content (EN / KH)", "FAQs (EN / KH)"]);
    expect(screen.getByTestId("text-tab")).toBeInTheDocument();
    expect(screen.queryByTestId("json-tab")).toBeNull();
    expect(screen.queryByTestId("tool-status-row")).toBeNull();
    expect(screen.getByRole("link", { name: /Preview tool/ })).toHaveAttribute("href", "/admin/tools/retention-builder");
    expect(screen.getByRole("heading", { name: "Edit: Retention Builder" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Guide & Content (EN / KH)" }));
    await waitFor(() => expect(screen.getByTestId("guide-tab")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("tab", { name: "FAQs (EN / KH)" }));
    await waitFor(() => expect(screen.getByTestId("faq-tab")).toBeInTheDocument());
  });
});

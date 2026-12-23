import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { I18nProvider } from "@/context/i18n-provider";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import { parseToolTab } from "@/components/tools/use-tool-tab";
import { registerDocs, resetDocRegistry } from "@/tools/docs/registry";
import { sampleDoc } from "@/tools/docs/__tests__/sample-doc";
import type { ToolDetail } from "@/features/categories";

let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/docs-tab-demo-tool",
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("@/workspace", () => ({ ToolWorkspaceHost: () => <div data-testid="workspace-host" /> }));

afterEach(() => {
  resetDocRegistry();
  search = "";
  window.history.replaceState(null, "", "/");
});

const detail: ToolDetail = {
  tool: {
    id: "1",
    code: "n",
    slug: "docs-tab-demo-tool",
    name: "Nginx Config Validator",
    categorySlug: "developer-tools",
    categoryName: "Developer Tools",
    status: "READY",
    usable: true,
    strategy: "CLIENT_SIDE",
  },
  definition: { files: null, options: [] },
  canonicalUrl: "",
  version: "1",
  related: [],
};

const view = (previewMode = false) =>
  render(
    <I18nProvider initialLocale="en">
      <ToolWorkspace detail={detail} previewMode={previewMode} />
    </I18nProvider>,
  );

describe("tool page tabs", () => {
  it("parses only known tab names", () => {
    expect(parseToolTab("docs")).toBe("docs");
    expect(parseToolTab("examples")).toBe("examples");
    expect(parseToolTab("nope")).toBe("tool");
    expect(parseToolTab(null)).toBe("tool");
  });

  it("opens on the Tool tab with the workspace visible and no docs rendered", () => {
    view();
    expect(screen.getByRole("tab", { name: "Tool" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("workspace-host")).toBeVisible();
    expect(screen.queryByTestId("tool-documentation")).not.toBeInTheDocument();
  });

  it("switches tabs, keeps the workspace mounted and writes ?tab= to the URL", () => {
    registerDocs([sampleDoc("docs-tab-demo-tool")]);
    view();
    fireEvent.click(screen.getByTestId("tab-docs"));
    expect(screen.getByTestId("tool-documentation")).toHaveAttribute("data-source", "registry");
    expect(screen.getByTestId("workspace-host")).not.toBeVisible();
    expect(window.location.search).toBe("?tab=docs");
    fireEvent.click(screen.getByTestId("tab-examples"));
    expect(screen.getByTestId("tool-examples")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("tab-tool"));
    expect(window.location.search).toBe("");
    expect(screen.getByTestId("workspace-host")).toBeVisible();
  });

  it("deep-links to the Documentation tab with ?tab=docs", () => {
    search = "tab=docs";
    view();
    expect(screen.getByRole("tab", { name: "Documentation" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("tool-documentation")).toHaveAttribute("data-source", "fallback");
  });

  it("does not add tabs to the admin preview", () => {
    view(true);
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });
});

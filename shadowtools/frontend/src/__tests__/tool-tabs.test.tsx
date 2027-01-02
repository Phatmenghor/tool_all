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

  const current = () => screen.getByRole("link", { current: "location" });

  it("shows the tool, documentation and examples on one page", () => {
    view();
    expect(current()).toHaveTextContent("Tool");
    expect(screen.getByTestId("workspace-host")).toBeVisible();
    expect(screen.getByTestId("tool-documentation")).toBeVisible();
    expect(screen.getByTestId("tool-examples")).toBeVisible();
  });

  it("jumps to a section and writes ?tab= to the URL", () => {
    registerDocs([sampleDoc("docs-tab-demo-tool")]);
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    view();
    expect(screen.getByTestId("tool-documentation")).toHaveAttribute("data-source", "registry");
    fireEvent.click(screen.getByTestId("tab-docs"));
    expect(current()).toHaveTextContent("Documentation");
    expect(window.location.search).toBe("?tab=docs");
    expect(scrolled.mock.contexts.at(-1)).toHaveProperty("id", "tool-panel-docs");
    fireEvent.click(screen.getByTestId("tab-tool"));
    expect(window.location.search).toBe("");
  });

  it("deep-links to the Documentation section with ?tab=docs", () => {
    search = "tab=docs";
    view();
    expect(current()).toHaveTextContent("Documentation");
    expect(screen.getByTestId("tool-documentation")).toHaveAttribute("data-source", "fallback");
  });

  it("gives the admin preview the same sections as the public page", () => {
    view(true);
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    expect(screen.getByTestId("tool-documentation")).toBeInTheDocument();
  });

  const content = {
    sections: [{ id: "s", sectionKey: "how_to_use", sectionType: "STEPS", titleEn: "How to use", bodyHtmlEn: "<ol><li>Go.</li></ol>" }],
    faqs: [{ id: "f", questionEn: "Is it free?", answerHtmlEn: "<p>Yes.</p>" }],
  };
  const withGuide = () =>
    render(
      <I18nProvider initialLocale="en">
        <ToolWorkspace
          detail={detail}
          content={content}
          guide={<p data-testid="db-guide">Guide</p>}
          faq={<p data-testid="db-faq">FAQ</p>}
        />
      </I18nProvider>,
    );

  it("shows the database guide once, beside only what it leaves out", () => {
    withGuide();
    expect(screen.getByTestId("db-guide")).toBeVisible();
    expect(screen.getByTestId("db-faq")).toBeVisible();
    expect(screen.queryByRole("heading", { name: /How to use/ })).not.toBeInTheDocument();
    // the database has no About section, so the overview stays
    expect(screen.getByRole("heading", { name: /Overview/ })).toBeInTheDocument();
  });

  it("lets hand-written documentation replace the database guide, which stays in the HTML", () => {
    registerDocs([sampleDoc("docs-tab-demo-tool", { faq: [{ question: { en: "Doc question", kh: "ក" }, answer: { en: "A", kh: "ក" } }] })]);
    withGuide();
    expect(screen.getByTestId("db-guide")).not.toBeVisible();
    expect(screen.getByRole("heading", { name: /How to use/ })).toBeInTheDocument();
    expect(screen.getByTestId("db-faq")).toBeVisible();
    expect(screen.queryByText("Doc question")).not.toBeInTheDocument();
  });
});

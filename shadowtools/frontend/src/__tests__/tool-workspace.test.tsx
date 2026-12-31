import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import type { ToolDetail, ToolStatus } from "@/features/categories";

// The shared workspace has its own tests under src/workspace/__tests__; here only the entry-point routing is checked.
vi.mock("@/workspace", () => ({ ToolWorkspaceHost: () => <div data-testid="workspace-host" /> }));

function detail(over: Partial<ToolDetail["tool"]> = {}): ToolDetail {
  return {
    tool: {
      id: "1",
      code: "pdf_024",
      name: "Compress PDF",
      slug: "compress-pdf",
      categorySlug: "pdf-tools",
      categoryName: "PDF Tools",
      strategy: "CLIENT_SIDE",
      status: "IMPLEMENTED",
      usable: true,
      ...over,
    },
    definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" },
    canonicalUrl: "https://x.test/tools/pdf-tools/compress-pdf",
    version: "1.0.0",
    related: [],
  };
}

describe("ToolWorkspace honesty", () => {
  it.each<ToolStatus>(["PLANNED", "DESIGNED", "IN_PROGRESS"])("shows Coming soon and no workspace for %s tools", (status) => {
    render(<ToolWorkspace detail={detail({ status, usable: false })} />);
    expect(screen.getByText("This tool is coming soon")).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-host")).not.toBeInTheDocument();
  });

  it("explains BLOCKED tools instead of offering a broken workspace", () => {
    render(<ToolWorkspace detail={detail({ status: "BLOCKED", usable: false })} />);
    expect(screen.getByText("This tool is temporarily unavailable")).toBeInTheDocument();
    expect(screen.getByText(/needs a component that is not enabled/)).toBeInTheDocument();
    expect(screen.queryByTestId("workspace-host")).not.toBeInTheDocument();
  });

  it("shows unavailable (not coming soon) for an implemented tool that is not usable", () => {
    render(<ToolWorkspace detail={detail({ status: "IMPLEMENTED", usable: false })} />);
    expect(screen.getByText("This tool is temporarily unavailable")).toBeInTheDocument();
  });
});

describe("ToolWorkspace for a working tool", () => {
  it("opens the shared workspace", () => {
    render(<ToolWorkspace detail={detail()} />);
    expect(screen.getByTestId("workspace-host")).toBeInTheDocument();
  });
});

describe("ToolWorkspace previewMode", () => {
  it("renders the real workspace for a PLANNED, non-usable tool", () => {
    render(<ToolWorkspace detail={detail({ status: "PLANNED", usable: false })} previewMode />);
    expect(screen.queryByText("This tool is coming soon")).not.toBeInTheDocument();
    expect(screen.getByTestId("workspace-host")).toBeInTheDocument();
  });
});

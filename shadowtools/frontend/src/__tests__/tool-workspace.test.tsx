import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/features/auth/account/store/slice/account-slice";
import { ToolDetail, ToolStatus, PlanLimits } from "@/features/catalogs";

// These tests cover the previous (legacy) client workspace page, which stays available as a fallback; the new workspace has its own tests under src/workspace/__tests__.
vi.mock("@/workspace", () => ({ usesWorkspace: () => false, ToolWorkspaceHost: () => null }));


const LIMITS: PlanLimits = { maxFileMb: 15, maxPages: 50, batchEnabled: false, authenticated: false };

function detail(over: Partial<ToolDetail["tool"]> = {}): ToolDetail {
  return {
    tool: { id: "1", code: "pdf_024", name: "Compress PDF", slug: "compress-pdf", catalogSlug: "pdf-tools", catalogName: "PDF Tools", strategy: "SERVER_WORKER", status: "IMPLEMENTED", usable: true, ...over },
    definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" },
    canonicalUrl: "https://x.test/tools/pdf-tools/compress-pdf", version: "1.0.0", related: [],
  };
}

function renderTool(d: ToolDetail, limits: PlanLimits | null = LIMITS) {
  const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
  return render(<Provider store={store}><ToolWorkspace detail={d} /></Provider>);
}

describe("ToolWorkspace honesty", () => {
  it.each<ToolStatus>(["PLANNED", "DESIGNED", "IN_PROGRESS"])("shows Coming soon and NO upload box for %s tools", (status) => {
    renderTool(detail({ status, usable: false }));
    expect(screen.getByText("This tool is coming soon")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /choose files/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /process file/i })).not.toBeInTheDocument();
  });

  it("explains BLOCKED tools instead of offering a broken upload", () => {
    renderTool(detail({ status: "BLOCKED", usable: false }));
    expect(screen.getByText("This tool is temporarily unavailable")).toBeInTheDocument();
    expect(screen.getByText(/conversion component that is not enabled/)).toBeInTheDocument();
  });

  it("shows unavailable (not coming soon) for an implemented tool whose worker is down", () => {
    renderTool(detail({ status: "IMPLEMENTED", usable: false }));
    expect(screen.getByText("This tool is temporarily unavailable")).toBeInTheDocument();
  });
});

describe("ToolWorkspace for a working tool", () => {
  it("shows the plan limits and the real upload rules", () => {
    renderTool(detail());
    expect(screen.getByText(/up to 15 MB · 50 pages/)).toBeInTheDocument();
    expect(screen.getByText(/Up to 20 files · \.pdf · 15 MB each/)).toBeInTheDocument();
  });

  it("keeps the action disabled and says why until enough files are added", () => {
    renderTool(detail());
    expect(screen.getByRole("button", { name: "Process file" })).toBeDisabled();
    expect(screen.getByText("Add at least 2 files to continue")).toBeInTheDocument();
  });

  it("renders non-file client workspace for CLIENT_SIDE tools", () => {
    const clientDetail: ToolDetail = {
      ...detail({ slug: "json-formatter", strategy: "CLIENT_SIDE", engineCode: "json-formatter" }),
      definition: { files: null, options: [], output: "text" },
    };
    renderTool(clientDetail);
    expect(screen.getByText(/Runs locally in your browser/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Process file" })).not.toBeInTheDocument();
  });

});

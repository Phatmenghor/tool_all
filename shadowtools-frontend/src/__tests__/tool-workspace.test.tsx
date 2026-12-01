import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import { ToolDetail, ToolStatus, PlanLimits } from "@/types/catalog";

const LIMITS: PlanLimits = { plan: "FREE", maxFileMb: 15, maxPages: 50, adsEnabled: true, premiumTools: false, batchEnabled: false, authenticated: false };

function detail(over: Partial<ToolDetail["tool"]> = {}): ToolDetail {
  return {
    tool: { id: "1", code: "pdf_009", name: "Merge PDF", slug: "merge-pdf", categorySlug: "pdf-tools", categoryName: "PDF Tools", tier: "FREEMIUM", premium: false, status: "IMPLEMENTED", usable: true, featured: false, ...over },
    definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" },
    canonicalUrl: "https://x.test/tools/pdf-tools/merge-pdf", version: "1.0.0", related: [],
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
    expect(screen.getByText(/\.pdf · up to 15 MB · max 20 files/)).toBeInTheDocument();
  });

  it("keeps the action disabled and says why until enough files are added", () => {
    renderTool(detail());
    expect(screen.getByRole("button", { name: "Process file" })).toBeDisabled();
    expect(screen.getByText("Add at least 2 files to continue")).toBeInTheDocument();
  });

  it("does not paywall tools even if legacy premium flag is set", () => {
    renderTool(detail({ premium: true }));
    expect(screen.queryByText("This tool is currently restricted")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Process file" })).toBeInTheDocument();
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

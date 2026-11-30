import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/redux/features/account/store/slice/account-slice";
import { ToolDetail, ToolStatus, UsageSnapshot } from "@/types/catalog";

const USAGE: UsageSnapshot = { plan: "FREE", maxFileMb: 15, maxPages: 50, jobsPerDay: 10, usedToday: 3, remaining: 7, adsEnabled: true, premiumTools: false, batchEnabled: false, authenticated: false };

function detail(over: Partial<ToolDetail["tool"]> = {}): ToolDetail {
  return {
    tool: { id: "1", code: "pdf_009", name: "Merge PDF", slug: "merge-pdf", categorySlug: "pdf-tools", categoryName: "PDF Tools", tier: "FREEMIUM", premium: false, status: "IMPLEMENTED", usable: true, featured: false, ...over },
    definition: { files: { label: "PDF files", accept: [".pdf"], min: 2, max: 20 }, options: [], output: "pdf" },
    canonicalUrl: "https://x.test/tools/pdf-tools/merge-pdf", version: "1.0.0", related: [],
  };
}

function renderTool(d: ToolDetail, usage: UsageSnapshot | null = USAGE) {
  const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { usage, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true, subscription: null } } });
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
  it("shows the plan allowance and the real upload rules", () => {
    renderTool(detail());
    expect(screen.getByText(/FREE plan/)).toBeInTheDocument();
    expect(screen.getByText(/7 of 10 files left today/)).toBeInTheDocument();
    expect(screen.getByText(/up to 15 MB · 50 pages/)).toBeInTheDocument();
    expect(screen.getByText(/\.pdf · up to 15 MB · max 20 files/)).toBeInTheDocument();
  });

  it("keeps the action disabled and says why until enough files are added", () => {
    renderTool(detail());
    expect(screen.getByRole("button", { name: "Process file" })).toBeDisabled();
    expect(screen.getByText("Add at least 2 files to continue")).toBeInTheDocument();
  });

  it("blocks free users from premium tools with a clear upgrade path", () => {
    renderTool(detail({ premium: true }));
    expect(screen.getByRole("alert")).toHaveTextContent("This is a Pro tool");
    expect(screen.getByRole("link", { name: "See plans" })).toHaveAttribute("href", "/pricing");
    expect(screen.queryByRole("button", { name: /process file/i })).not.toBeInTheDocument();
  });

  it("lets Pro users through to premium tools", () => {
    renderTool(detail({ premium: true }), { ...USAGE, plan: "PRO", premiumTools: true });
    expect(screen.queryByText("This is a Pro tool")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Process file" })).toBeInTheDocument();
  });

  it("disables processing when today's allowance is used up", () => {
    renderTool(detail(), { ...USAGE, usedToday: 10, remaining: 0 });
    expect(screen.getByRole("button", { name: "Process file" })).toBeDisabled();
    expect(screen.getByText(/used today's allowance/)).toBeInTheDocument();
  });
});

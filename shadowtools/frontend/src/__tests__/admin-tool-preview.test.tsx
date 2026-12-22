import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { ToolWorkspace } from "@/components/tools/tool-workspace";
import accountReducer from "@/features/auth/account/store/slice/account-slice";
import { getAdminBreadcrumbs, ROUTES } from "@/constants/app-routes/routes";
import { toolsTableColumns } from "@/components/tables/tools-table";
import type { ToolDetail } from "@/features/catalogs";

function detail(over: Partial<ToolDetail["tool"]> = {}): ToolDetail {
  return {
    tool: { id: "1", code: "x", name: "Text Cleaner", slug: "remove-extra-spaces", catalogSlug: "text", catalogName: "Text", status: "PLANNED", usable: false, strategy: "SERVER", engineCode: "remove-extra-spaces", ...over },
    definition: { files: null, options: [], output: "text" },
    canonicalUrl: "https://x.test/remove-extra-spaces", version: "1.0.0", related: [],
  };
}

function renderTool(props: Partial<React.ComponentProps<typeof ToolWorkspace>> & { detail: ToolDetail }) {
  const store = configureStore({ reducer: { account: accountReducer }, preloadedState: { account: { limits: null, favorites: [], favoritesLoaded: false, history: null, isHistoryLoading: true } } });
  return render(<Provider store={store}><ToolWorkspace {...props} /></Provider>);
}

describe("ToolWorkspace previewMode", () => {
  const opens: string[] = [];
  class FakeXhr {
    upload = {} as Record<string, unknown>;
    open(_m: string, url: string) { opens.push(url); }
    setRequestHeader() {}
    send() {}
    abort() {}
  }
  afterEach(() => { opens.length = 0; vi.unstubAllGlobals(); });

  it("renders the real workspace for a PLANNED, non-usable tool and posts to the preview endpoint", () => {
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
    renderTool({ detail: detail(), previewMode: true, submitEndpoint: "/api/v1/admin/tools/preview/jobs", engineAvailable: true });
    expect(screen.queryByText("This tool is coming soon")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    expect(opens).toEqual(["/api/v1/admin/tools/preview/jobs"]);
  });

  it("shows the engine-missing notice but still renders the form", () => {
    renderTool({ detail: detail(), previewMode: true, engineAvailable: false });
    expect(screen.getByTestId("engine-missing-notice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /run/i })).toBeInTheDocument();
  });

  it("without previewMode a non-usable tool still shows Coming soon (public behaviour unchanged)", () => {
    renderTool({ detail: detail() });
    expect(screen.getByText("This tool is coming soon")).toBeInTheDocument();
    expect(screen.queryByTestId("engine-missing-notice")).not.toBeInTheDocument();
  });
});

describe("admin routes and table links", () => {
  it("builds the preview breadcrumbs", () => {
    expect(getAdminBreadcrumbs("/admin/tools/json-formatter")).toEqual([
      { label: "Dashboard", href: "/admin" },
      { label: "Tool catalog", href: "/admin/tools" },
      { label: "json-formatter" },
    ]);
    expect(getAdminBreadcrumbs("/admin/tools")).toEqual([{ label: "Dashboard", href: "/admin" }, { label: "Tool catalog" }]);
  });

  it("builds the edit breadcrumbs with a link back to the preview", () => {
    expect(getAdminBreadcrumbs("/admin/tools/data-retention-schedule-builder")).toEqual([
      { label: "Dashboard", href: "/admin" },
      { label: "Tool catalog", href: "/admin/tools" },
      { label: "data-retention-schedule-builder" },
    ]);
    expect(getAdminBreadcrumbs("/admin/tools/data-retention-schedule-builder/edit")).toEqual([
      { label: "Dashboard", href: "/admin" },
      { label: "Tool catalog", href: "/admin/tools" },
      { label: "data-retention-schedule-builder", href: "/admin/tools/data-retention-schedule-builder" },
      { label: "Edit" },
    ]);
    expect(ROUTES.DASHBOARD.TOOL_EDIT("x")).toBe("/admin/tools/x/edit");
  });

  it("links the tool name and the preview button to /admin/tools/{slug}", () => {
    const onPreview = vi.fn();
    const cols = toolsTableColumns({ onEdit: vi.fn(), onDelete: vi.fn(), onPreview });
    const row = { ...detail().tool, createdAt: "2026-01-01T00:00:00Z" } as ToolDetail["tool"];
    const name = render(<div>{cols[0].render!(row, 0)}</div>);
    expect(name.container.querySelector("a")).toHaveAttribute("href", ROUTES.DASHBOARD.TOOL_PREVIEW("remove-extra-spaces"));
    expect(name.container.querySelector("a")).not.toHaveAttribute("target");
    name.unmount();
    const actions = render(<div>{cols[cols.length - 1].render!(row, 0)}</div>);
    const buttons = actions.container.querySelectorAll("button");
    expect(buttons.length).toBe(3);   // preview, edit, delete
    fireEvent.click(buttons[0]);
    expect(onPreview).toHaveBeenCalledWith(row);
  });

  it("renders Python, Spring, Frontend, and Hybrid runtime pills in the admin tools table", () => {
    const cols = toolsTableColumns({ onEdit: vi.fn(), onDelete: vi.fn() });
    const runtimeCol = cols.find((c) => c.key === "strategy");
    expect(runtimeCol).toBeDefined();
    expect(runtimeCol?.label).toBe("Runtime");

    const base = { ...detail().tool, createdAt: "2026-01-01T00:00:00Z" } as ToolDetail["tool"];
    const { rerender, getByTestId } = render(<div>{runtimeCol!.render!({ ...base, strategy: "SERVER_WORKER" }, 0)}</div>);
    expect(getByTestId("runtime-python")).toHaveTextContent("Python");

    rerender(<div>{runtimeCol!.render!({ ...base, strategy: "JAVA_BACKEND" }, 0)}</div>);
    expect(getByTestId("runtime-spring")).toHaveTextContent("Spring");

    rerender(<div>{runtimeCol!.render!({ ...base, strategy: "CLIENT_SIDE" }, 0)}</div>);
    expect(getByTestId("runtime-frontend")).toHaveTextContent("Frontend");

    rerender(<div>{runtimeCol!.render!({ ...base, strategy: "HYBRID" }, 0)}</div>);
    expect(getByTestId("runtime-hybrid")).toHaveTextContent("Frontend + Python");
  });
});

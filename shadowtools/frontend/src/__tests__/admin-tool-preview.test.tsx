import { describe, expect, it, vi } from "vitest";
import { translator } from "@/i18n";
import { fireEvent, render } from "@testing-library/react";
import { getAdminBreadcrumbs, ROUTES } from "@/constants/app-routes/routes";
import { toolsTableColumns } from "@/components/tables/tools-table";
import type { ToolDetail } from "@/features/categories";

function detail(over: Partial<ToolDetail["tool"]> = {}): ToolDetail {
  return {
    tool: {
      id: "1",
      code: "x",
      name: "Text Cleaner",
      slug: "remove-extra-spaces",
      categorySlug: "text",
      categoryName: "Text",
      status: "PLANNED",
      usable: false,
      strategy: "CLIENT_SIDE",
      engineCode: "remove-extra-spaces",
      ...over,
    },
    definition: { files: null, options: [], output: "text" },
    canonicalUrl: "https://x.test/remove-extra-spaces",
    version: "1.0.0",
    related: [],
  };
}

describe("admin routes and table links", () => {
  it("builds the preview breadcrumbs", () => {
    expect(getAdminBreadcrumbs("/admin/tools/json-formatter")).toEqual([
      { label: "Dashboard", href: "/admin" },
      { label: "Tool category", href: "/admin/tools" },
      { label: "json-formatter" },
    ]);
    expect(getAdminBreadcrumbs("/admin/tools")).toEqual([{ label: "Dashboard", href: "/admin" }, { label: "Tool category" }]);
  });

  it("builds the edit breadcrumbs with a link back to the preview", () => {
    expect(getAdminBreadcrumbs("/admin/tools/data-retention-schedule-builder")).toEqual([
      { label: "Dashboard", href: "/admin" },
      { label: "Tool category", href: "/admin/tools" },
      { label: "data-retention-schedule-builder" },
    ]);
    expect(getAdminBreadcrumbs("/admin/tools/data-retention-schedule-builder/edit")).toEqual([
      { label: "Dashboard", href: "/admin" },
      { label: "Tool category", href: "/admin/tools" },
      { label: "data-retention-schedule-builder", href: "/admin/tools/data-retention-schedule-builder" },
      { label: "Edit" },
    ]);
    expect(ROUTES.DASHBOARD.TOOL_EDIT("x")).toBe("/admin/tools/x/edit");
  });

  it("links the tool name and the preview button to /admin/tools/{slug}", () => {
    const onPreview = vi.fn();
    const cols = toolsTableColumns({ t: translator("en"), onEdit: vi.fn(), onDelete: vi.fn(), onPreview });
    const row = { ...detail().tool, createdAt: "2026-01-01T00:00:00Z" } as ToolDetail["tool"];
    const name = render(<div>{cols[0].render!(row, 0)}</div>);
    expect(name.container.querySelector("a")).toHaveAttribute("href", ROUTES.DASHBOARD.TOOL_PREVIEW("remove-extra-spaces"));
    expect(name.container.querySelector("a")).not.toHaveAttribute("target");
    name.unmount();
    const actions = render(<div>{cols[cols.length - 1].render!(row, 0)}</div>);
    const buttons = actions.container.querySelectorAll("button");
    expect(buttons.length).toBe(3); // preview, edit, delete
    fireEvent.click(buttons[0]);
    expect(onPreview).toHaveBeenCalledWith(row);
  });

  it("renders Frontend, Server API and Custom runtime pills in the admin tools table", () => {
    const cols = toolsTableColumns({ t: translator("en"), onEdit: vi.fn(), onDelete: vi.fn() });
    const runtimeCol = cols.find((c) => c.key === "strategy");
    expect(runtimeCol).toBeDefined();
    expect(runtimeCol?.label).toBe("Runtime");

    const base = { ...detail().tool, createdAt: "2026-01-01T00:00:00Z" } as ToolDetail["tool"];
    const { rerender, getByTestId } = render(<div>{runtimeCol!.render!({ ...base, strategy: "CLIENT_SIDE" }, 0)}</div>);
    expect(getByTestId("runtime-frontend")).toHaveTextContent("Frontend");

    rerender(<div>{runtimeCol!.render!({ ...base, strategy: "SERVER_API" }, 0)}</div>);
    expect(getByTestId("runtime-spring")).toHaveTextContent("Spring");

    rerender(<div>{runtimeCol!.render!({ ...base, strategy: "CUSTOM" }, 0)}</div>);
    expect(getByTestId("runtime-custom")).toHaveTextContent("Custom");
  });
});

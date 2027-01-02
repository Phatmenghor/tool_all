// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkspaceShell } from "./workspace-shell";

const dispatch = vi.fn();
vi.mock("@/redux/store", () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (pick: (s: unknown) => unknown) => pick({ workspace: { layouts: {}, history: [] } }),
}));

const frame = (previewMode: boolean, options?: string) => (
  <WorkspaceShell
    slug="demo"
    title="Demo"
    toolbar={null}
    input={<p>in</p>}
    output={<p>out</p>}
    options={options ? <p>{options}</p> : undefined}
    inputLabel="Input"
    outputLabel="Result"
    status={null}
    mobilePane="input"
    onMobilePane={() => {}}
    previewMode={previewMode}
  />
);

afterEach(() => vi.clearAllMocks());

describe("options column and page width", () => {
  it("puts the options after both panes", () => {
    render(frame(false, "settings"));
    const panes = screen.getByTestId("resizable-panels");
    const column = screen.getByRole("complementary", { name: "Options" });
    expect(column).toHaveTextContent("settings");
    expect(panes.compareDocumentPosition(column) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("is open until hidden with its button, and resizes with the arrow keys", () => {
    render(frame(false, "settings"));
    const toggle = screen.getByTestId("options-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ payload: { slug: "demo", patch: { optionsHidden: true } } }));
    fireEvent.keyDown(screen.getByRole("separator", { name: "Resize options" }), { key: "ArrowLeft" });
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ payload: { slug: "demo", patch: { optionsWidth: 304 } } }));
  });
  it("fills the window on a public page, not in the admin preview", () => {
    const { rerender } = render(frame(false));
    expect(screen.getByTestId("tool-workspace-shell").className).toContain("lg:mx-[calc(50%-50vw+1rem)]");
    expect(screen.queryByRole("complementary")).toBeNull();
    rerender(frame(true));
    expect(screen.getByTestId("tool-workspace-shell").className).not.toContain("50vw");
  });
});

import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { PaneFrame } from "./pane-frame";
import { PaneZoom } from "./pane-zoom";

const Editor = () => {
  const [value, setValue] = useState("");
  return <textarea aria-label="text" value={value} onChange={(e) => setValue(e.target.value)} />;
};

describe("pane full screen", () => {
  it("keeps the same elements and typed text, and closes with Escape and the button", () => {
    render(
      <PaneFrame label="Input" testId="pane">
        <Editor />
      </PaneFrame>,
    );
    const box = screen.getByLabelText("text");
    fireEvent.change(box, { target: { value: "kept" } });
    const open = screen.getByRole("button", { name: "Fullscreen: Input" });
    fireEvent.click(open);
    expect(screen.getByTestId("pane")).toHaveClass("fixed", "inset-0");
    expect(document.body.style.overflow).toBe("hidden");
    expect(screen.getByLabelText("text")).toBe(box);
    expect(box).toHaveValue("kept");
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.getByTestId("pane")).not.toHaveClass("fixed");
    expect(document.body.style.overflow).toBe("");
    expect(open).toHaveFocus();
    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: "Exit fullscreen: Input" }));
    expect(screen.getByTestId("pane")).not.toHaveClass("fixed");
  });

  it("leaves Escape to a menu opened above the pane", () => {
    render(
      <>
        <PaneFrame label="Result" testId="pane">
          <p>done</p>
        </PaneFrame>
        <div role="menu">
          <button type="button">item</button>
        </div>
      </>,
    );
    fireEvent.click(screen.getByTestId("pane-zoom"));
    fireEvent.keyDown(screen.getByRole("button", { name: "item" }), { key: "Escape" });
    expect(screen.getByTestId("pane")).toHaveClass("fixed");
  });

  it("offers one button for a tabbed pane and none for a pane without a header", () => {
    const { unmount } = render(
      <PaneZoom label="Result" tabs={<span>tabs</span>} testId="pane">
        <PaneFrame label="Source">
          <p>body</p>
        </PaneFrame>
      </PaneZoom>,
    );
    expect(screen.getAllByTestId("pane-zoom")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("pane-zoom"));
    expect(screen.getByTestId("pane")).toHaveClass("fixed");
    unmount();
    render(
      <PaneFrame label="Result" hideHeader>
        <p>body</p>
      </PaneFrame>,
    );
    expect(screen.queryByTestId("pane-zoom")).not.toBeInTheDocument();
  });
});

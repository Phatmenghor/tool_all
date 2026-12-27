import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import workspaceReducer from "../state/workspace-slice";
import { ResizablePanels } from "../shell/resizable-panels";
import { CodeEditor } from "../viewers/code-editor";
import { CodeView } from "../viewers/code-view";
import { TreeView } from "../viewers/tree-view";
import { TableView } from "../viewers/table-view";
import { OptionsPopover } from "../shell/options-popover";
import { WorkspaceShell } from "../shell/workspace-shell";
import type { OptionField } from "@/features/categories";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const store = () => configureStore({ reducer: { workspace: workspaceReducer } });

describe("ResizablePanels", () => {
  const Harness = ({ stacked = false }: { stacked?: boolean }) => {
    const [split, setSplit] = useState(50);
    return (
      <ResizablePanels first={<p>one</p>} second={<p>two</p>} split={split} onSplit={setSplit} stacked={stacked} label="Resize panels" />
    );
  };
  it("moves with the arrow keys within limits and resets on Enter", () => {
    render(<Harness />);
    const sep = screen.getByRole("separator", { name: "Resize panels" });
    expect(sep).toHaveAttribute("aria-valuenow", "50");
    fireEvent.keyDown(sep, { key: "ArrowRight" });
    expect(sep).toHaveAttribute("aria-valuenow", "52");
    fireEvent.keyDown(sep, { key: "ArrowLeft", shiftKey: true });
    expect(sep).toHaveAttribute("aria-valuenow", "42");
    fireEvent.keyDown(sep, { key: "Home" });
    expect(sep).toHaveAttribute("aria-valuenow", "20");
    fireEvent.keyDown(sep, { key: "Enter" });
    expect(sep).toHaveAttribute("aria-valuenow", "50");
  });
  it("uses up and down when stacked", () => {
    render(<Harness stacked />);
    const sep = screen.getByRole("separator");
    expect(sep).toHaveAttribute("aria-orientation", "horizontal");
    fireEvent.keyDown(sep, { key: "ArrowDown" });
    expect(sep).toHaveAttribute("aria-valuenow", "52");
  });
});

describe("viewers", () => {
  it("editor shows line numbers, marks the error line and edits", () => {
    const onChange = vi.fn();
    render(<CodeEditor value={'{\n"a": 1,\n}'} onChange={onChange} language="json" errorLine={3} aria-label="in" />);
    expect(screen.getByText("3")).toHaveClass("text-destructive");
    fireEvent.change(screen.getByLabelText("in"), { target: { value: "x" } });
    expect(onChange).toHaveBeenCalledWith("x");
  });
  it("code view draws lines with numbers", () => {
    render(<CodeView text={"a\nb\nc"} language="text" aria-label="out" />);
    expect(screen.getByLabelText("out")).toHaveAttribute("aria-readonly", "true");
    expect(screen.getByText("3")).toBeInTheDocument();
  });
  it("tree collapses and expands", () => {
    render(<TreeView value={{ user: { name: "Sok" } }} />);
    expect(screen.getByText(/"Sok"/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button")[0]);
    expect(screen.queryByText(/"Sok"/)).not.toBeInTheDocument();
  });
  it("table sorts by a column", () => {
    render(<TableView data={{ columns: ["n"], rows: [{ n: "2" }, { n: "10" }, { n: "1" }], truncated: false }} />);
    fireEvent.click(screen.getByRole("button", { name: "n" }));
    const cells = screen
      .getAllByRole("cell")
      .filter((_, i) => i % 2 === 1)
      .map((c) => c.textContent);
    expect(cells).toEqual(["1", "2", "10"]);
  });
});

describe("OptionsPopover", () => {
  const fields: OptionField[] = [
    {
      name: "kind",
      label: "Declare as",
      type: "select",
      default: "interface",
      options: [
        { value: "interface", label: "interface" },
        { value: "type", label: "type" },
      ],
    },
    {
      name: "indent",
      label: "Indent",
      type: "select",
      default: "2",
      options: [
        { value: "2", label: "2" },
        { value: "4", label: "4" },
      ],
    },
  ];
  it("shows the changed count on the button and opens the form with Reset", () => {
    const onReset = vi.fn();
    render(
      <OptionsPopover
        fields={fields}
        basicNames={["kind"]}
        values={{ kind: "type" }}
        onChange={() => undefined}
        onReset={onReset}
        changedCount={1}
      />,
    );
    expect(screen.getByTestId("options-badge")).toHaveTextContent("1");
    fireEvent.click(screen.getByTestId("options-button"));
    expect(screen.getByTestId("options-popover")).toBeInTheDocument();
    expect(screen.getByTestId("more-options")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("options-reset"));
    expect(onReset).toHaveBeenCalled();
  });
  it("has no badge at defaults", () => {
    render(
      <OptionsPopover
        fields={fields}
        basicNames={["kind"]}
        values={{}}
        onChange={() => undefined}
        onReset={() => undefined}
        changedCount={0}
      />,
    );
    expect(screen.queryByTestId("options-badge")).toBeNull();
  });
});

describe("WorkspaceShell", () => {
  it("renders both panes, the status bar and toggles focus mode", () => {
    render(
      <Provider store={store()}>
        <WorkspaceShell
          slug="t"
          title="Tool"
          toolbar={<span>bar</span>}
          input={<p>in-pane</p>}
          output={<p>out-pane</p>}
          inputLabel="Input"
          outputLabel="Result"
          status={<span>ready</span>}
          mobilePane="input"
          onMobilePane={() => undefined}
        />
      </Provider>,
    );
    expect(screen.getByText("in-pane")).toBeInTheDocument();
    expect(screen.getByText("out-pane")).toBeInTheDocument();
    expect(screen.getByTestId("status-bar")).toHaveTextContent("ready");
    expect(screen.getByTestId("tool-workspace-shell")).toHaveAttribute("data-focus", "false");
    fireEvent.click(screen.getByTestId("focus-button"));
    expect(screen.getByTestId("tool-workspace-shell")).toHaveAttribute("data-focus", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByTestId("tool-workspace-shell")).toHaveAttribute("data-focus", "false");
  });
});

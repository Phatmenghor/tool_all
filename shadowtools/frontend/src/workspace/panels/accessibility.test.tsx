import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { afterEach, expect, it, vi } from "vitest";
import { AppCodeEditor } from "@/components/custom";
import { I18nPreviewScope } from "@/context/i18n-provider";
import type { LayoutProps } from "../lib/types";
import { OptionsPopover } from "../shell/options-popover";
import { ResizablePanels } from "../shell/resizable-panels";
import workspaceReducer from "../state/workspace-slice";
import { PdfWorkspace } from "./pdf-workspace";
import { ResultPane } from "./result-pane";
import { RunBar } from "./run-bar";
import { StatusContent } from "./status-content";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

afterEach(() => vi.unstubAllGlobals());

const props = {
  detail: {
    tool: { slug: "rotate-pdf", name: "Rotate PDF" },
  } as LayoutProps["detail"],
  engine: {} as LayoutProps["engine"],
  shape: {
    layout: "editor-output",
    inputs: [{ id: "text", kind: "text" }],
    formFields: [],
    inlineFields: [],
    optionFields: [],
    basicNames: [],
    files: null,
    live: false,
    regenerate: false,
    inputLanguage: "text",
    outputLanguage: "json",
  },
  session: {
    text: "abc",
    inputText: () => "abc",
    changedCount: 0,
    files: [],
    values: {},
    resetAll: vi.fn(),
    resetOptions: vi.fn(),
    setText: vi.fn(),
    setValues: vi.fn(),
    setValue: vi.fn(),
    setFiles: vi.fn(),
    setInputText: vi.fn(),
    buildShare: () => ({ url: "", inputsDropped: false }),
  },
  runner: {
    output: null,
    error: null,
    detail: null,
    doneSec: null,
    stale: false,
    reason: null,
    running: false,
    progress: 0,
    tooLong: false,
    run: vi.fn(),
    cancel: vi.fn(),
  },
  previewMode: true,
  examples: [],
  onSample: null,
  applyExample: vi.fn(),
} satisfies LayoutProps;

it("lets Tab and Shift+Tab leave the code editor and keeps a documented indent shortcut", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(
    <>
      <AppCodeEditor value="abc" language="text" onChange={onChange} />
      <button>After editor</button>
    </>,
  );
  const editor = screen.getByRole("textbox") as HTMLTextAreaElement;
  editor.focus();
  await user.tab();
  expect(screen.getByRole("button", { name: "After editor" })).toHaveFocus();
  await user.tab({ shift: true });
  expect(editor).toHaveFocus();
  await user.tab({ shift: true });
  expect(screen.getByTestId("code-editor-fullscreen")).toHaveFocus();
  expect(onChange).not.toHaveBeenCalled();
  expect(editor).toHaveAccessibleDescription("Indent with Ctrl+]");
  editor.focus();
  editor.setSelectionRange(1, 2);
  fireEvent.keyDown(editor, { key: "]", ctrlKey: true });
  expect(onChange).toHaveBeenCalledWith("a  c");
});

function panelFor(tab: HTMLElement) {
  const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
  expect(panel).toHaveAttribute("role", "tabpanel");
  expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  return panel;
}

it("links each result tab to its own panel and switches the visible panel with the keyboard", () => {
  render(<ResultPane {...props} runner={{ ...props.runner, output: { text: '{"answer":42}' } }} />);
  const result = screen.getByTestId("view-tab-result");
  const tree = screen.getByTestId("view-tab-tree");
  expect(panelFor(result)).toBeVisible();
  expect(panelFor(tree)).not.toBeVisible();
  fireEvent.keyDown(result, { key: "ArrowRight" });
  expect(tree).toHaveFocus();
  expect(panelFor(result)).not.toBeVisible();
  expect(panelFor(tree)).toBeVisible();
  expect(within(panelFor(tree)!).getByTestId("tree-view")).toBeInTheDocument();
});

it("names the PDF tablist in Khmer and links the disabled result tab as well as Pages", () => {
  const store = configureStore({ reducer: { workspace: workspaceReducer } });
  render(
    <Provider store={store}>
      <I18nPreviewScope locale="kh">
        <PdfWorkspace {...props} />
      </I18nPreviewScope>
    </Provider>,
  );
  expect(screen.getByRole("tablist", { name: "ទំព័រ និងលទ្ធផល" })).toBeInTheDocument();
  expect(panelFor(screen.getByTestId("right-tab-pages"))).toBeVisible();
  const result = screen.getByTestId("right-tab-result");
  expect(result).toBeDisabled();
  expect(panelFor(result)).not.toBeVisible();
});

it.each([false, true])("names Options and restores focus after Done and Escape (mobile=%s)", async (mobile) => {
  const user = userEvent.setup();
  vi.stubGlobal("matchMedia", () => ({ matches: mobile }));
  render(<OptionsPopover fields={[]} basicNames={[]} values={{}} onChange={vi.fn()} onReset={vi.fn()} changedCount={0} />);
  const trigger = screen.getByRole("button", { name: "Options" });
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "Options" })).toContainElement(document.activeElement as HTMLElement);
  await user.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(trigger).toHaveFocus());
  await user.keyboard("{Enter}");
  expect(screen.getByRole("dialog", { name: "Options" })).toBeVisible();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("keeps the full validation reason available from Run and blocks activation until valid", async () => {
  const run = vi.fn();
  const user = userEvent.setup();
  const runner = { ...props.runner, run, reason: "Choose an output format before running this tool." };
  const { rerender } = render(<RunBar {...props} runner={runner} />);
  const button = screen.getByTestId("workspace-run");
  expect(button).toHaveAccessibleDescription(runner.reason);
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByTestId("submit-hint")).not.toHaveClass("truncate");
  button.focus();
  await user.keyboard("{Enter} ");
  await user.click(button);
  expect(run).not.toHaveBeenCalled();
  rerender(<RunBar {...props} runner={{ ...runner, reason: null, tooLong: true }} />);
  expect(button).toHaveAccessibleDescription(/text is too long/);
  rerender(<RunBar {...props} runner={{ ...runner, reason: null }} />);
  await user.click(button);
  expect(run).toHaveBeenCalledOnce();
});

it("announces run milestones while progress, details and input metrics stay outside the live region", () => {
  const { rerender } = render(<StatusContent {...props} />);
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();
  const running = { ...props.runner, running: true, progress: 20, detail: "Reading file" };
  rerender(<StatusContent {...props} runner={running} />);
  expect(status.textContent).toBe("Processing…");
  expect(status).not.toContainElement(screen.getByTestId("status-input-size"));
  expect(screen.getByTestId("status-running")).toHaveTextContent("20%");
  rerender(<StatusContent {...props} runner={{ ...running, progress: 75, detail: "Writing file" }} />);
  expect(status.textContent).toBe("Processing…");
  rerender(<StatusContent {...props} runner={{ ...props.runner, output: { text: "done" } }} />);
  expect(status.textContent).toBe("Done");
  rerender(<StatusContent {...props} runner={{ ...props.runner, error: "Failed" }} />);
  expect(status.textContent).toBe("Error");
  rerender(<StatusContent {...props} shape={{ ...props.shape, live: true }} runner={running} />);
  expect(status).toBeEmptyDOMElement();
});

it("links the separator to the first pane and offers pointer-operable presets", async () => {
  const user = userEvent.setup();
  const onSplit = vi.fn();
  render(
    <ResizablePanels
      first={<p>First pane</p>}
      second={<p>Second pane</p>}
      split={50}
      onSplit={onSplit}
      stacked={false}
      label="Resize panels"
    />,
  );
  const separator = screen.getByRole("separator");
  const controlledPane = document.getElementById(separator.getAttribute("aria-controls") ?? "");
  expect(controlledPane).toContainElement(screen.getByText("First pane"));
  const trigger = screen.getByRole("button", { name: "Pane size presets" });
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "80% first pane" }));
  expect(onSplit).toHaveBeenCalledWith(80);
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("keeps the focused submit control mounted as Run changes to Cancel and back", () => {
  const { rerender } = render(<RunBar {...props} runner={props.runner} />);
  const submit = screen.getByTestId("workspace-run");
  submit.focus();

  rerender(<RunBar {...props} runner={{ ...props.runner, running: true }} />);
  expect(screen.getByTestId("workspace-cancel")).toBe(submit);
  expect(submit).toHaveFocus();

  rerender(<RunBar {...props} runner={{ ...props.runner, output: { text: "result" } }} />);
  expect(screen.getByTestId("workspace-run")).toBe(submit);
  expect(submit).toHaveFocus();
});

it("shows the picture of an image result above its report", async () => {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} }));
  const file = { name: "inverted.png", mime: "image/png", content: new Blob(["x"], { type: "image/png" }) };
  render(<ResultPane {...props} runner={{ ...props.runner, output: { file, json: { width: 64 } } }} />);
  expect(await screen.findByRole("img", { name: "inverted.png" })).toBeInTheDocument();
  expect(screen.getByTestId("result-report")).toBeInTheDocument();
});

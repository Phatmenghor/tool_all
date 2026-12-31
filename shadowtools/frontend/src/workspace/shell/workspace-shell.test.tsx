import { configureStore } from "@reduxjs/toolkit";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { Provider } from "react-redux";
import { afterEach, expect, it, vi } from "vitest";
import { PaneButton, PaneFrame } from "../panels/pane-frame";
import { RunStatusAnnouncement } from "../panels/status-content";
import workspace from "../state/workspace-slice";
import { WorkspaceShell, type MobilePane } from "./workspace-shell";

function Harness({ result }: { result?: object }) {
  const [pane, setPane] = useState<MobilePane>("input");
  return (
    <>
      <button>Outside</button>
      <WorkspaceShell
        slug="focus-test"
        title="Workspace test"
        toolbar={null}
        input={<button>Submit</button>}
        output={<button>Download</button>}
        inputLabel="Input"
        outputLabel="Result"
        status={<RunStatusAnnouncement running={!result} failed={false} completed={Boolean(result)} />}
        mobilePane={pane}
        onMobilePane={setPane}
        completedResult={result}
      />
    </>
  );
}

function setup(mobile: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches: mobile }));
  const store = configureStore({ reducer: { workspace } });
  const view = (result?: object) => (
    <Provider store={store}>
      <Harness result={result} />
    </Provider>
  );
  const { rerender } = render(view());
  return (result: object) => rerender(view(result));
}

afterEach(() => vi.unstubAllGlobals());

it("traps Focus mode navigation and restores the Focus button after Escape and Exit", async () => {
  const user = userEvent.setup();
  setup(false);
  await user.click(screen.getByTestId("focus-button"));
  const dialog = screen.getByRole("dialog", { name: "Workspace test" });
  const close = within(dialog).getByTestId("focus-exit");
  expect(close).toHaveFocus();
  expect(screen.queryByRole("button", { name: "Outside" })).toBeNull();

  const controls = within(dialog).getAllByRole("button");
  controls.at(-1)?.focus();
  await user.tab();
  expect(close).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.getByTestId("focus-button")).toHaveFocus());

  await user.keyboard("{Enter}");
  await user.click(screen.getByTestId("focus-exit"));
  await waitFor(() => expect(screen.getByTestId("focus-button")).toHaveFocus());
});

it("selects the mobile Result tab and moves focus there from the submitted pane", () => {
  const finish = setup(true);
  screen.getByRole("button", { name: "Submit" }).focus();
  finish({ text: "first" });
  const result = screen.getByRole("tab", { name: "Result" });
  expect(result).toHaveFocus();
  expect(result).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("button", { name: "Download" })).toBeVisible();
});

it("preserves outside focus and announces completion while the input remains open", () => {
  const finish = setup(true);
  const outside = screen.getByRole("button", { name: "Outside" });
  outside.focus();
  finish({ text: "first" });
  expect(outside).toHaveFocus();
  expect(screen.getByRole("tab", { name: "Input" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("status")).toHaveTextContent("Done");
});

it("keeps the primary pane action visible and offers secondary actions in narrow panes", async () => {
  let notify: ResizeObserverCallback | undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        notify = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  const user = userEvent.setup();
  const clear = vi.fn();
  render(
    <PaneFrame
      label="Input"
      actions={<PaneButton icon={null}>Sample</PaneButton>}
      secondaryActions={
        <PaneButton icon={null} onClick={clear}>
          Clear
        </PaneButton>
      }
    >
      Content
    </PaneFrame>,
  );
  expect(screen.getByRole("button", { name: "Clear" })).toBeVisible();
  act(() => notify?.([{ contentRect: { width: 260 } } as ResizeObserverEntry], {} as ResizeObserver));
  expect(screen.getByRole("heading", { name: "Input" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Sample" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  const more = screen.getByRole("button", { name: "More actions for Input" });
  await user.click(more);
  await user.click(screen.getByRole("button", { name: "Clear" }));
  expect(clear).toHaveBeenCalledOnce();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(more).toHaveFocus());
});

it("scrolls a workspace that is partly off screen back into view when a result or error arrives", () => {
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: -300, bottom: 400 } as DOMRect);
  const finish = setup(false);
  expect(scroll).not.toHaveBeenCalled();
  finish({ text: "first" });
  expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
  vi.restoreAllMocks();
});

it("phone: the highlighted segment always matches the visible pane, also after the auto-switch on a result", async () => {
  const user = userEvent.setup();
  const rerender = setup(true);
  const selected = () =>
    screen
      .getAllByRole("tab")
      .filter((t) => t.getAttribute("aria-selected") === "true")
      .map((t) => t.textContent);
  expect(selected()).toEqual(["Input"]);
  expect(screen.getByText("Submit")).toBeInTheDocument();
  rerender({ done: true });
  await waitFor(() => expect(selected()).toEqual(["Result"]));
  expect(screen.getByText("Download")).toBeInTheDocument();
  expect(screen.queryByText("Submit")).toBeNull();
  await user.click(screen.getByTestId("mobile-tab-input"));
  expect(selected()).toEqual(["Input"]);
  expect(screen.getByText("Submit")).toBeInTheDocument();
  expect(screen.queryByText("Download")).toBeNull();
});

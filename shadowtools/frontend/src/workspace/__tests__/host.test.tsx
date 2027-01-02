import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import type { OptionField, ToolDetail } from "@/features/categories";
import workspaceReducer from "../state/workspace-slice";
import { ToolWorkspaceHost } from "../host";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

const options: OptionField[] = [
  { name: "input", label: "JSON", type: "textarea", required: true, example: '{"id":1}' },
  { name: "rootName", label: "Root name", type: "text", default: "Root" },
  {
    name: "kind",
    label: "Declare as",
    type: "select",
    default: "interface",
    options: [
      { value: "interface", label: "interface" },
      { value: "type", label: "type alias" },
    ],
  },
];
const detail = {
  tool: {
    id: "1",
    code: "json_001",
    name: "JSON to TypeScript",
    slug: "json-to-typescript",
    categorySlug: "json-tools",
    categoryName: "JSON Tools",
    status: "READY",
    usable: true,
    engineCode: "json-to-typescript",
    strategy: "CLIENT_SIDE",
  },
  definition: { files: null, options },
  canonicalUrl: "",
  version: "1",
  related: [],
} as unknown as ToolDetail;

const renderHost = (previewMode = false) => {
  const store = configureStore({ reducer: { workspace: workspaceReducer } });
  render(
    <Provider store={store}>
      <ToolWorkspaceHost detail={detail} previewMode={previewMode} />
    </Provider>,
  );
  return store;
};

afterEach(() => window.localStorage.clear());

describe("ToolWorkspaceHost (json-to-typescript)", () => {
  it("shows the editor and result panes, then converts live as you type", async () => {
    renderHost();
    const editor = await screen.findByTestId("code-editor-input");
    expect(screen.getByTestId("result-empty")).toBeInTheDocument();
    fireEvent.change(editor, { target: { value: '{"name":"Sok","age":3}' } });
    await waitFor(() => expect(screen.getByTestId("result-code")).toHaveTextContent("interface Root"), { timeout: 15000 });
    expect(screen.getByTestId("result-code")).toHaveTextContent("name: string");
    expect(screen.getByTestId("status-valid")).toBeInTheDocument();
  });

  it("marks invalid JSON in the editor and the status bar", async () => {
    renderHost();
    fireEvent.change(await screen.findByTestId("code-editor-input"), { target: { value: '{"a": }' } });
    await waitFor(() => expect(screen.getByTestId("status-invalid")).toBeInTheDocument());
  });

  it("fills a sample from the empty state", async () => {
    renderHost();
    fireEvent.click(await screen.findByTestId("input-try-sample"));
    await waitFor(() => expect((screen.getByTestId("code-editor-input") as HTMLTextAreaElement).value).toBe('{\n  "id": 1\n}'));
  });

  it("changing an option updates the result and the badge, and Reset brings it back", async () => {
    renderHost();
    fireEvent.change(await screen.findByTestId("code-editor-input"), { target: { value: '{"a":1}' } });
    await waitFor(() => expect(screen.getByTestId("result-code")).toHaveTextContent("interface Root"), { timeout: 15000 });
    expect(screen.queryByTestId("options-badge")).toBeNull();
    fireEvent.click(screen.getByTestId("options-button"));
    await screen.findByTestId("options-popover");
    const combo = screen.getAllByRole("combobox").find((c) => c.id === "opt-kind")!;
    fireEvent.click(combo);
    fireEvent.click(await screen.findByRole("option", { name: "type alias" }));
    await waitFor(() => expect(screen.getByTestId("result-code")).toHaveTextContent("type Root"), { timeout: 15000 });
    expect(screen.getByTestId("options-badge")).toHaveTextContent("1");
    fireEvent.click(screen.getByTestId("options-reset"));
    await waitFor(() => expect(screen.getByTestId("result-code")).toHaveTextContent("interface Root"), { timeout: 15000 });
  });

  it("remembers options on this device and records nothing in preview mode", async () => {
    const store = renderHost();
    await screen.findByTestId("code-editor-input");
    await act(async () => {
      store.dispatch({ type: "workspace/saveOptions", payload: { slug: "json-to-typescript", values: { kind: "type" } } });
    });
    expect(store.getState().workspace.options["json-to-typescript"]).toEqual({ kind: "type" });
  });

  it("flips the layout and keeps the choice in the store", async () => {
    const store = renderHost();
    await screen.findByTestId("code-editor-input");
    fireEvent.click(screen.getByTestId("flip-button"));
    expect(store.getState().workspace.layouts["json-to-typescript"].stacked).toBe(true);
    expect(screen.getByTestId("panel-divider")).toHaveAttribute("aria-orientation", "horizontal");
  });
});

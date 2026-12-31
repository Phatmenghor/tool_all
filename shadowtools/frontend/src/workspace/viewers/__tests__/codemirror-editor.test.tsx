import { render, screen } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { describe, expect, it, vi } from "vitest";
import { CodeMirrorEditor } from "../codemirror-editor";

const viewOf = () => EditorView.findFromDOM(screen.getByTestId("code-editor"))!;
const SAMPLE = '{\n\t"name": "សុខ",  \r\n  "html": "<img src=x onerror=alert(1)>"\n}';

describe("CodeMirrorEditor", () => {
  it("shows the text as text, keeps it exactly and labels the box", () => {
    const text = SAMPLE.replace("\r", "");
    render(<CodeMirrorEditor value={text} onChange={() => {}} language="json" aria-label="Input" />);
    expect(viewOf().state.doc.toString()).toBe(text);
    expect(screen.getByTestId("code-editor-input").getAttribute("aria-label")).toBe("Input");
    expect(screen.getByTestId("code-editor").querySelector("img")).toBeNull();
  });

  it("reports typing, but not a value pushed in from outside", () => {
    const onChange = vi.fn();
    const { rerender } = render(<CodeMirrorEditor value="a" onChange={onChange} />);
    viewOf().dispatch({ changes: { from: 1, insert: "b" }, userEvent: "input.type" });
    expect(onChange).toHaveBeenLastCalledWith("ab");
    onChange.mockClear();
    rerender(<CodeMirrorEditor value="replaced" onChange={onChange} />);
    expect(viewOf().state.doc.toString()).toBe("replaced");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("marks the error line and stops typing past the limit", () => {
    const onChange = vi.fn();
    render(<CodeMirrorEditor value={"{\n}"} onChange={onChange} language="json" errorLine={2} maxLength={3} />);
    expect(screen.getByTestId("code-editor").querySelectorAll(".cm-errorLine")).toHaveLength(1);
    viewOf().dispatch({ changes: { from: 3, insert: "xx" }, userEvent: "input.type" });
    expect(viewOf().state.doc.toString()).toBe("{\n}");
    expect(onChange).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GIT_TOOLS } from "@/tools/client/git";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import { GitEditorLayout, GitResultPane } from "./panels";

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: (props: LayoutProps) => (
    <>
      {props.onSample && <button onClick={props.onSample}>Sample</button>}
      {props.screen?.panels?.inputNotice?.(props)}
    </>
  ),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ shape }: LayoutProps) => <output>{shape.outputLanguage}</output>,
}));

function detailFor(slug: string) {
  const options = GIT_TOOLS[slug].options.map(({ options: choices, ...field }) => ({
    ...field,
    label: field.name,
    options: choices?.map(({ value, label }) => ({ value, label: label ?? value })),
  }));
  return { tool: { slug }, definition: { options, files: null } } as LayoutProps["detail"];
}

function shapeFor(slug: string) {
  return inferShape(detailFor(slug), { hideTextInput: true }, getToolScreen(slug));
}

describe("Git workspace", () => {
  it("keeps every Git field reachable in its editor, form or options and uses manual Run", () => {
    for (const [slug, tool] of Object.entries(GIT_TOOLS)) {
      expect(getToolScreen(slug), slug).toBeDefined();
      const shape = shapeFor(slug);
      expect(shape.layout, slug).toBe(tool.input ? "editor-output" : "form-result");
      expect(shape.live || shape.regenerate, slug).toBe(false);
      const fields =
        shape.layout === "editor-output"
          ? [...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : [])), ...shape.inlineFields]
          : shape.formFields;
      expect([...fields, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
  });

  it("shows search criteria and output formats next to their editors", () => {
    expect(shapeFor("git-log-search-tool").inlineFields.map((f) => f.name)).toEqual(["query", "where"]);
    expect(shapeFor("git-statistics-exporter").inlineFields.map((f) => f.name)).toEqual(["format"]);
    expect(shapeFor("git-patch-splitter").inlineFields.map((f) => f.name)).toEqual(["by"]);
  });

  it("offers both localized examples and preserves the editor's single-sample fallback", () => {
    const applyExample = vi.fn();
    const props = {
      examples: [
        { label: "ឧទាហរណ៍មូលដ្ឋាន", text: "first" },
        { label: "ឧទាហរណ៍កម្រិតខ្ពស់", text: "second" },
      ],
      runner: { running: false },
      applyExample,
      onSample: vi.fn(),
    } as unknown as LayoutProps;

    const { rerender } = render(<GitEditorLayout {...props} />);
    fireEvent.click(screen.getByRole("button", { name: props.examples[0].label }));
    fireEvent.click(screen.getByRole("button", { name: props.examples[1].label }));
    expect(applyExample.mock.calls).toEqual([[0], [1]]);
    expect(screen.queryByRole("button", { name: "Sample" })).toBeNull();

    rerender(<GitEditorLayout {...props} examples={props.examples.slice(0, 1)} />);
    fireEvent.click(screen.getByRole("button", { name: "Sample" }));
    expect(props.onSample).toHaveBeenCalledOnce();
  });

  it("updates the result language when a tool switches export formats", () => {
    const props = {
      shape: shapeFor("git-statistics-exporter"),
      runner: { output: { file: { name: "git-statistics.json", mime: "application/json" } } },
    } as unknown as LayoutProps;
    const { rerender } = render(<GitResultPane {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent("json");

    rerender(
      <GitResultPane
        {...props}
        runner={{ ...props.runner, output: { file: { name: "git-statistics.csv", mime: "text/csv", content: "author,commits" } } }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("csv");
  });
});

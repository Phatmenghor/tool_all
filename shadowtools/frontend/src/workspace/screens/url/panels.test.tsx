import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { URL_TOOLS } from "@/tools/client/url";
import { describeOption } from "@/tools/client/url/core/fields";
import { toEngine } from "@/tools/client/url/core/spec";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import { UrlCompactFormLayout, UrlEditorLayout, UrlResultPane } from "./panels";

vi.mock("@/context/i18n-provider", () => ({ useOptionalI18n: () => ({ locale: "kh" }) }));

vi.mock("../../layouts/editor-output", () => ({
  EditorOutputLayout: (props: LayoutProps) => (
    <>
      {props.onSample && <button onClick={props.onSample}>Sample</button>}
      {props.screen?.panels?.inputNotice?.(props)}
    </>
  ),
}));

vi.mock("../../layouts/form-result", () => ({
  FormResultLayout: (props: LayoutProps) => (
    <>
      <button onClick={() => props.applyExample(0)}>Apply</button>
      <span>{props.shape.formFields.find((field) => field.name === "input")?.type}</span>
      <button onClick={() => props.session.setValues({ input: "example.org" })}>Edit</button>
    </>
  ),
}));

vi.mock("../../panels/result-pane", () => ({
  ResultPane: ({ shape }: LayoutProps) => <output>{shape.outputLanguage}</output>,
}));

function propsFor(slug: string): LayoutProps {
  const options = URL_TOOLS[slug].options.map(({ options: choices, ...field }) => {
    const help = describeOption(field);
    return {
      ...field,
      label: field.name,
      description: help?.[0],
      descriptionKh: help?.[1],
      options: choices?.map(({ value, label }) => ({ value, label: label ?? value })),
    };
  });
  const detail = { tool: { slug }, definition: { options, files: null } } as unknown as LayoutProps["detail"];
  const toolScreen = getToolScreen(slug);
  const shape = inferShape(detail, { hideTextInput: true }, toolScreen);
  return {
    detail,
    shape,
    screen: toolScreen,
    examples: [],
    runner: { running: false },
    session: { setText: vi.fn(), setValues: vi.fn() },
    applyExample: vi.fn(),
    onSample: vi.fn(),
  } as unknown as LayoutProps;
}

describe("URL workspace", () => {
  it("registers every field once and keeps all URL tools on manual Run", () => {
    for (const [slug, tool] of Object.entries(URL_TOOLS)) {
      const { shape, screen: toolScreen } = propsFor(slug);
      expect(toolScreen?.Layout, slug).toBeDefined();
      expect(shape.live || shape.regenerate, slug).toBe(false);
      const visible =
        shape.layout === "form-result"
          ? shape.formFields
          : [...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : [])), ...shape.inlineFields];
      expect([...visible, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
    expect(propsFor("expiring-short-url-generator").shape.formFields.map((field) => field.name)).toEqual(["input", "expiresAt"]);
    expect(propsFor("bulk-url-shortener").shape.inlineFields.map((field) => field.name)).toContain("expiresInMinutes");
    expect(propsFor("url-list-splitter").shape.inlineFields.map((field) => field.name)).toEqual(["by", "size"]);
  });

  it("shows both editor examples and clears the duplicate sample text before subsequent edits run", async () => {
    const props = propsFor("url-protocol-extractor");
    const examples = [
      { label: "ឧទាហរណ៍មូលដ្ឋាន", text: "http://example.com" },
      { label: "ឧទាហរណ៍កម្រិតខ្ពស់", text: "https://example.com" },
    ];
    const { rerender } = render(<UrlEditorLayout {...props} examples={examples} />);
    expect(screen.getByText(describeOption(URL_TOOLS["url-protocol-extractor"].options[0])![1])).toBeVisible();
    for (const example of examples) fireEvent.click(screen.getByRole("button", { name: example.label }));
    expect(props.applyExample).toHaveBeenNthCalledWith(2, 1);
    expect(props.session.setText).toHaveBeenLastCalledWith("");
    expect(screen.queryByRole("button", { name: "Sample" })).toBeNull();

    rerender(<UrlEditorLayout {...props} examples={examples} runner={{ ...props.runner, running: true }} />);
    expect(screen.getByRole("button", { name: examples[1].label })).toBeDisabled();
    rerender(<UrlEditorLayout {...props} />);
    expect(screen.getByRole("button", { name: "Sample" })).toBeVisible();

    const engine = toEngine(URL_TOOLS["url-protocol-extractor"]);
    const result = await engine({ text: "", options: { input: "ftp://example.org/" } });
    expect(result).toMatchObject({ text: "ftp\n" });
  });

  it("uses a single-line reference filter and leaves form values in charge after applying or editing a sample", () => {
    const props = propsFor("url-reference");
    render(<UrlCompactFormLayout {...props} />);
    expect(screen.getByText("text")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(props.applyExample).toHaveBeenCalledWith(0);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(props.session.setValues).toHaveBeenCalledWith({ input: "example.org" });
    expect(vi.mocked(props.session.setText).mock.calls).toEqual([[""], [""]]);
  });

  it("uses the delivered format for structured output", () => {
    const props = propsFor("url-parser");
    const runner = { ...props.runner, output: { file: { mime: "application/json; charset=utf-8", name: "url.json", content: "{}" } } };
    render(<UrlResultPane {...props} runner={runner} />);
    expect(screen.getByRole("status")).toHaveTextContent("json");
  });
});

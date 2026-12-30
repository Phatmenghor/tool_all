import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CRON_TOOLS } from "@/tools/client/cron";
import { inferShape } from "../../lib/infer";
import type { LayoutProps } from "../../lib/types";
import { getToolScreen } from "../../registry";
import "./index";
import { CronEditorLayout, CronResultPane } from "./panels";

vi.mock("@/context/i18n-provider", () => ({ useOptionalI18n: () => ({ locale: "kh" }) }));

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

function shapeFor(slug: string) {
  const options = CRON_TOOLS[slug].options.map(({ options: choices, desc, ...field }) => ({
    ...field,
    label: field.name,
    description: desc?.[0],
    descriptionKh: desc?.[1],
    options: choices?.map(({ value, label }) => ({ value, label: label ?? value })),
  }));
  const detail = { tool: { slug }, definition: { options, files: null } } as unknown as LayoutProps["detail"];
  return inferShape(detail, { hideTextInput: true }, getToolScreen(slug));
}

describe("Cron workspace", () => {
  it("keeps every field reachable and uses manual Run across the family", () => {
    for (const [slug, tool] of Object.entries(CRON_TOOLS)) {
      expect(getToolScreen(slug), slug).toBeDefined();
      const shape = shapeFor(slug);
      expect(shape.layout, slug).toBe(tool.input ? "editor-output" : "form-result");
      expect(shape.live || shape.regenerate, slug).toBe(false);
      const fields = tool.input
        ? [...shape.inputs.flatMap((input) => (input.kind === "field" ? [input.field] : [])), ...shape.inlineFields]
        : shape.formFields;
      expect([...fields, ...shape.optionFields].map((field) => field.name).sort(), slug).toEqual(
        tool.options.map((field) => field.name).sort(),
      );
    }
  });

  it("places the main operation settings beside their editors", () => {
    expect(shapeFor("cron-next-n-executions-calculator").inlineFields.map((f) => f.name)).toEqual(["dialect", "timezone", "from", "count"]);
    expect(shapeFor("bulk-cron-dialect-converter").inlineFields.map((f) => f.name)).toEqual(["dialect", "target"]);
    expect(shapeFor("cron-log-search-tool").inlineFields.map((f) => f.name)).toEqual(["query", "regex"]);
    expect(shapeFor("kubernetes-cronjob-editor").inputLanguage).toBe("yaml");
  });

  it("displays Khmer field help and applies each example, retaining the fallback when there are no examples", () => {
    const slug = "cron-next-n-executions-calculator";
    const applyExample = vi.fn();
    const props = {
      shape: shapeFor(slug),
      examples: [
        { label: "ឧទាហរណ៍មូលដ្ឋាន", text: "0 9 * * *" },
        { label: "ឧទាហរណ៍កម្រិតខ្ពស់", text: "*/20 9 * * 1-5" },
      ],
      runner: { running: false },
      applyExample,
      onSample: vi.fn(),
    } as unknown as LayoutProps;

    const { rerender } = render(<CronEditorLayout {...props} />);
    expect(screen.getByText(CRON_TOOLS[slug].options.find((field) => field.name === "input")!.desc![1])).toBeVisible();
    for (const example of props.examples) fireEvent.click(screen.getByRole("button", { name: example.label }));
    expect(applyExample.mock.calls).toEqual([[0], [1]]);
    expect(screen.queryByRole("button", { name: "Sample" })).toBeNull();

    rerender(<CronEditorLayout {...props} runner={{ ...props.runner, running: true }} />);
    expect(screen.getByRole("button", { name: props.examples[1].label })).toBeDisabled();

    rerender(<CronEditorLayout {...props} examples={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Sample" }));
    expect(props.onSample).toHaveBeenCalledOnce();
  });

  it("highlights the delivered manifest or report by file format", () => {
    const props = {
      shape: shapeFor("kubernetes-cronjob-editor"),
      runner: { output: { file: { name: "cronjob.yaml", mime: "text/plain" } } },
    } as unknown as LayoutProps;
    const { rerender } = render(<CronResultPane {...props} />);
    expect(screen.getByRole("status")).toHaveTextContent("yaml");

    rerender(
      <CronResultPane {...props} runner={{ ...props.runner, output: { file: { name: "report.txt", mime: "text/plain", content: "" } } }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("text");
  });
});
